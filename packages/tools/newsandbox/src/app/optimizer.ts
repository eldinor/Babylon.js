import type { LoadedAssetInfo, OptimizationResult, OptimizerSettings } from "./model";
import { encodeKtxTextures } from "../features/ktx/encodeKtxTextures";
import type { KtxEncodingOptions } from "../features/ktx/types";
import type { GltfOptimizerOptions } from "../features/optimizer/types";
import { optimizeGlb } from "../features/optimizer/optimizeGlb";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { Logger, WebIO, type JSONDocument } from "@gltf-transform/core";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

function getFileExtension(name: string): string {
    const index = name.lastIndexOf(".");
    return index === -1 ? "" : name.slice(index).toLowerCase();
}

function getFileName(file: File): string {
    const extended = file as File & { correctName?: string; webkitRelativePath?: string };
    return extended.correctName || extended.webkitRelativePath || file.name;
}

function createWebIo(): WebIO {
    return new WebIO()
        .registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({
            "meshopt.decoder": MeshoptDecoder,
            "meshopt.encoder": MeshoptEncoder,
        });
}

function getResizeValue(settings: OptimizerSettings): [number, number] | undefined {
    if (settings.resize === "No Resize") {
        return undefined;
    }

    const value = Number(settings.resize);
    return Number.isFinite(value) ? [value, value] : undefined;
}

function isKtxMode(settings: OptimizerSettings): boolean {
    return (
        settings.textureMode === "ktx2-uastc" ||
        settings.textureMode === "ktx2-etc1s" ||
        settings.textureMode === "ktx2-mix" ||
        settings.textureMode === "ktx2-user"
    );
}

function getReusableOptimizerOptions(settings: OptimizerSettings): GltfOptimizerOptions {
    const resize = getResizeValue(settings);
    const targetFormat = settings.textureMode === "webp" || settings.textureMode === "png" ? settings.textureMode : undefined;

    return {
        dedup: settings.dedup,
        prune: settings.prune,
        flatten: settings.flatten,
        join: settings.join,
        resample: settings.resample,
        quantize: settings.quantize,
        reorder: settings.reorder,
        gpuInstancing: settings.gpuInstancing,
        meshopt: {
            enabled: settings.meshopt,
            level: settings.meshoptLevel,
        },
        simplify: {
            enabled: settings.simplify,
            ratio: settings.simplifyRatio,
            error: settings.simplifyError,
            lockBorder: settings.simplifyLockBorder,
        },
        weld: {
            enabled: settings.weld,
            tolerance: settings.weldTolerance,
            toleranceNormal: settings.weldToleranceNormal,
        },
        sparse: {
            enabled: settings.sparse,
            ratio: settings.sparseRatio,
        },
        texture: {
            targetFormat,
            resize,
        },
    };
}

function getKtxEncodingOptions(settings: OptimizerSettings): KtxEncodingOptions {
    return {
        textureMode: settings.textureMode as KtxEncodingOptions["textureMode"],
        qualityLevel: settings.qualityLevel,
        compressionLevel: settings.compressionLevel,
        supercompression: settings.supercompression,
        baseColorUASTC: settings.baseColorUASTC,
        normalUASTC: settings.normalUASTC,
        metallicUASTC: settings.metallicUASTC,
        emissiveUASTC: settings.emissiveUASTC,
        occlusionUASTC: settings.occlusionUASTC,
    };
}

async function readGltfJsonDocument(asset: LoadedAssetInfo): Promise<JSONDocument> {
    const sourceFile = asset.files.find((file) => getFileName(file) === asset.primaryFileName) ?? asset.files[0];
    const jsonText = await sourceFile.text();
    const json = JSON.parse(jsonText) as JSONDocument["json"];
    const resources: Record<string, Uint8Array> = {};

    for (const file of asset.files) {
        const name = getFileName(file);
        if (name === asset.primaryFileName) {
            continue;
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        resources[name] = bytes;

        const slashIndex = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
        if (slashIndex !== -1) {
            const baseName = name.slice(slashIndex + 1);
            if (!(baseName in resources)) {
                resources[baseName] = bytes;
            }
        }
    }

    return { json, resources };
}

async function readSourceDocument(asset: LoadedAssetInfo, io: WebIO) {
    const extension = getFileExtension(asset.primaryFileName);
    if (extension === ".glb") {
        const sourceFile = asset.files.find((file) => getFileName(file) === asset.primaryFileName) ?? asset.files[0];
        const sourceBytes = new Uint8Array(await sourceFile.arrayBuffer());
        return {
            document: await io.readBinary(sourceBytes),
            sourceExtension: extension,
        };
    }

    if (extension === ".gltf") {
        return {
            document: await io.readJSON(await readGltfJsonDocument(asset)),
            sourceExtension: extension,
        };
    }

    throw new Error("Optimization currently supports `.glb` and `.gltf` input only.");
}

export async function optimizeLoadedAsset(asset: LoadedAssetInfo, settings: OptimizerSettings): Promise<OptimizationResult> {
    const io = createWebIo();
    const { document } = await readSourceDocument(asset, io);
    const useKtx = isKtxMode(settings);
    document.setLogger(new Logger(Logger.Verbosity.INFO));

    if (useKtx) {
        const reusableOptions = getReusableOptimizerOptions(settings);
        const { prepareGltfOptimization } = await import("../features/optimizer/buildGltfOptimizerTransforms");
        const prepared = await prepareGltfOptimization(document, {
            ...reusableOptions,
            texture: {
                resize: reusableOptions.texture.resize,
            },
        });
        await document.transform(...prepared.transforms);
        await encodeKtxTextures(document, getKtxEncodingOptions(settings));
        const optimizedGlb = await io.writeBinary(document);
        const objectUrl = URL.createObjectURL(new Blob([optimizedGlb], { type: "model/gltf-binary" }));
        return {
            objectUrl,
            sizeBytes: optimizedGlb.byteLength || optimizedGlb.length,
        };
    }

    const optimizedSourceBytes = await io.writeBinary(document);
    const result = await optimizeGlb(optimizedSourceBytes, getReusableOptimizerOptions(settings));
    const objectUrl = URL.createObjectURL(new Blob([result.glb], { type: "model/gltf-binary" }));

    return {
        objectUrl,
        sizeBytes: result.sizeBytes || result.totalVramBytes,
    };
}
