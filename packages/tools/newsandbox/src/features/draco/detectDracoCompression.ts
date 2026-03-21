import type { LoadedAssetInfo } from "../../app/model";

function getFileName(file: File): string {
    const extended = file as File & { correctName?: string; webkitRelativePath?: string };
    return extended.correctName || extended.webkitRelativePath || file.name;
}

function getFileExtension(name: string): string {
    const index = name.lastIndexOf(".");
    return index === -1 ? "" : name.slice(index).toLowerCase();
}

function hasDracoExtensionInJson(json: unknown): boolean {
    const gltf = json as {
        extensionsUsed?: string[];
        extensionsRequired?: string[];
        meshes?: Array<{
            primitives?: Array<{
                extensions?: Record<string, unknown>;
            }>;
        }>;
    };

    if (gltf.extensionsUsed?.includes("KHR_draco_mesh_compression") || gltf.extensionsRequired?.includes("KHR_draco_mesh_compression")) {
        return true;
    }

    return Boolean(
        gltf.meshes?.some((mesh) =>
            mesh.primitives?.some((primitive) => Boolean(primitive.extensions?.KHR_draco_mesh_compression))
        )
    );
}

async function readGlbJson(sourceBytes: Uint8Array): Promise<unknown> {
    if (sourceBytes.byteLength < 20) {
        return null;
    }

    const header = new Uint32Array(sourceBytes.buffer, sourceBytes.byteOffset, 3);
    if (header[0] !== 0x46546c67 || header[1] !== 2) {
        return null;
    }

    const jsonChunkHeader = new Uint32Array(sourceBytes.buffer, sourceBytes.byteOffset + 12, 2);
    if (jsonChunkHeader[1] !== 0x4e4f534a) {
        return null;
    }

    const jsonByteOffset = sourceBytes.byteOffset + 20;
    const jsonByteLength = jsonChunkHeader[0];
    const jsonText = new TextDecoder().decode(new Uint8Array(sourceBytes.buffer, jsonByteOffset, jsonByteLength));
    return JSON.parse(jsonText);
}

export async function detectDracoCompressionFromLoadedAsset(asset: LoadedAssetInfo): Promise<boolean> {
    const extension = getFileExtension(asset.primaryFileName);
    const sourceFile = asset.files.find((file) => getFileName(file) === asset.primaryFileName) ?? asset.files[0];

    if (extension === ".gltf") {
        return hasDracoExtensionInJson(JSON.parse(await sourceFile.text()));
    }

    if (extension === ".glb") {
        const json = await readGlbJson(new Uint8Array(await sourceFile.arrayBuffer()));
        return hasDracoExtensionInJson(json);
    }

    return false;
}

export async function detectDracoCompressionFromGlbBytes(glb: Uint8Array): Promise<boolean> {
    const json = await readGlbJson(glb);
    return hasDracoExtensionInJson(json);
}
