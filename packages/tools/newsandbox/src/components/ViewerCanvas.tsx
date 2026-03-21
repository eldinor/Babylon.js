import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { DragEvent, MutableRefObject } from "react";
import {
    AbstractMesh,
    ArcRotateCamera,
    Color4,
    CubeTexture,
    Engine,
    FilesInput,
    FramingBehavior,
    HemisphericLight,
    Layer,
    Mesh,
    MeshBuilder,
    PBRBaseMaterial,
    Scene,
    SceneLoader,
    StandardMaterial,
    Texture,
    Vector3,
    Viewport,
} from "@newsandbox/babylonjs-core";
import "@newsandbox/babylonjs-loaders/glTF";
import "./ViewerCanvas.css";
import type { EnvironmentPreset } from "../app/environmentPresets";
import type { LoadedAssetInfo } from "../app/model";
import { captureActiveSceneComparison } from "../features/screenshotCompare/captureSceneComparison";
import type { ScreenshotCompareResult } from "../features/screenshotCompare/types";

const OPTIMIZED_LAYER_MASK = 0x20000000;
const SOURCE_LAYER_MASK = 0x0fffffff;

function isTextureAsset(name: string): boolean {
    const lower = name.toLowerCase();
    return lower.endsWith(".ktx") || lower.endsWith(".ktx2") || lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp");
}

function getDisplayName(file: File): string {
    const extended = file as File & { correctName?: string; webkitRelativePath?: string };
    return extended.correctName || extended.webkitRelativePath || file.name;
}

function getSceneFile(files: File[]): File | undefined {
    const preferredExtensions = [".gltf", ".glb"];
    return files.find((file) => preferredExtensions.some((extension) => getDisplayName(file).toLowerCase().endsWith(extension)));
}

export interface ViewerSceneInfo {
    sourceLabel: string;
    message: string;
}

export interface ViewerCanvasHandle {
    loadFiles: (files: FileList | File[]) => Promise<void>;
    toggleInspector: () => Promise<void>;
    getLoadedAssetInfo: () => LoadedAssetInfo | null;
    compareScreenshots: () => Promise<ScreenshotCompareResult>;
}

interface ViewerCanvasProps {
    environment: EnvironmentPreset;
    skyboxEnabled: boolean;
    wireframeEnabled: boolean;
    optimizedAssetUrl: string | null;
    onSceneInfoChange: (info: ViewerSceneInfo) => void;
    onSourceAssetLoaded?: () => void;
}

export const ViewerCanvas = forwardRef<ViewerCanvasHandle, ViewerCanvasProps>(function ViewerCanvas(props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const sceneRef = useRef<Scene | null>(null);
    const loadedAssetRef = useRef<LoadedAssetInfo | null>(null);
    const optimizedMeshesRef = useRef<AbstractMesh[]>([]);
    const sourceSkyboxRef = useRef<Mesh | null>(null);
    const optimizedSkyboxRef = useRef<Mesh | null>(null);
    const environmentPathRef = useRef<string | null>(null);
    const secondaryCameraRef = useRef<ArcRotateCamera | null>(null);
    const compareOverlayRef = useRef<Layer | null>(null);
    const [isDragActive, setIsDragActive] = useState(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }

        const engine = new Engine(canvas, true, {
            preserveDrawingBuffer: true,
            stencil: true,
        });
        engineRef.current = engine;

        const scene = createPreviewScene(engine, canvas);
        sceneRef.current = scene;
        setupSplitView(scene, canvas, secondaryCameraRef);
        applyEnvironment(scene, props.environment, props.skyboxEnabled, sourceSkyboxRef, optimizedSkyboxRef, environmentPathRef);
        applyWireframe(scene, props.wireframeEnabled);
        props.onSceneInfoChange({
            sourceLabel: "Preview Scene",
            message: "Drag files onto the canvas or use Open to load a scene.",
        });

        const renderLoop = () => {
            sceneRef.current?.render();
        };
        engine.runRenderLoop(renderLoop);

        const handleResize = () => engine.resize();
        const resizeObserver = new ResizeObserver(() => {
            engine.resize();
        });
        resizeObserver.observe(canvas);
        window.addEventListener("resize", handleResize);

        return () => {
            engine.stopRenderLoop(renderLoop);
            resizeObserver.disconnect();
            window.removeEventListener("resize", handleResize);
            if (compareOverlayRef.current) {
                compareOverlayRef.current.dispose();
                compareOverlayRef.current = null;
            }
            sceneRef.current?.dispose();
            sceneRef.current = null;
            engineRef.current = null;
            engine.dispose();
        };
    }, []);

    useEffect(() => {
        const preventWindowDrop = (event: globalThis.DragEvent) => {
            event.preventDefault();
        };

        window.addEventListener("dragover", preventWindowDrop);
        window.addEventListener("drop", preventWindowDrop);

        return () => {
            window.removeEventListener("dragover", preventWindowDrop);
            window.removeEventListener("drop", preventWindowDrop);
        };
    }, []);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return;
        }

        applyEnvironment(scene, props.environment, props.skyboxEnabled, sourceSkyboxRef, optimizedSkyboxRef, environmentPathRef);
    }, [props.environment, props.skyboxEnabled]);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return;
        }

        applyWireframe(scene, props.wireframeEnabled);
    }, [props.wireframeEnabled]);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return;
        }

        void syncOptimizedAsset(scene, props.optimizedAssetUrl, optimizedMeshesRef);
    }, [props.optimizedAssetUrl]);

    useImperativeHandle(
        ref,
        () => ({
            loadFiles: async (inputFiles) => {
                const files = Array.from(inputFiles);
                if (!files.length) {
                    return;
                }

                await loadFilesIntoViewer(files, {
                    engineRef,
                    sceneRef,
                    canvasRef,
                    loadedAssetRef,
                    optimizedMeshesRef,
                    sourceSkyboxRef,
                    optimizedSkyboxRef,
                    environmentPathRef,
                    secondaryCameraRef,
                    compareOverlayRef,
                    environment: props.environment,
                    skyboxEnabled: props.skyboxEnabled,
                    wireframeEnabled: props.wireframeEnabled,
                    optimizedAssetUrl: props.optimizedAssetUrl,
                    onSceneInfoChange: props.onSceneInfoChange,
                    onSourceAssetLoaded: props.onSourceAssetLoaded,
                });
            },
            toggleInspector: async () => {
                const scene = sceneRef.current;
                if (!scene) {
                    return;
                }

                await import("@newsandbox/babylonjs-inspector");
                if (scene.debugLayer.isVisible()) {
                    scene.debugLayer.hide();
                    props.onSceneInfoChange({
                        sourceLabel: "Inspector",
                        message: "Inspector hidden.",
                    });
                } else {
                    await scene.debugLayer.show({ embedMode: true });
                    props.onSceneInfoChange({
                        sourceLabel: "Inspector",
                        message: "Inspector shown for the current scene.",
                    });
                }
            },
            getLoadedAssetInfo: () => loadedAssetRef.current,
            compareScreenshots: async () => {
                const scene = sceneRef.current;
                if (!scene) {
                    throw new Error("No scene is available for screenshot comparison.");
                }

                const result = await captureActiveSceneComparison(scene);
                showCompareOverlay(scene, result.diffDataUrl, compareOverlayRef);
                return result;
            },
        }),
        [props.environment, props.onSceneInfoChange, props.onSourceAssetLoaded, props.optimizedAssetUrl, props.skyboxEnabled, props.wireframeEnabled]
    );

    const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragActive(false);
        if (event.dataTransfer.files.length) {
            await loadFilesIntoViewer(Array.from(event.dataTransfer.files), {
                engineRef,
                sceneRef,
                canvasRef,
                loadedAssetRef,
                optimizedMeshesRef,
                sourceSkyboxRef,
                optimizedSkyboxRef,
                environmentPathRef,
                secondaryCameraRef,
                compareOverlayRef,
                environment: props.environment,
                skyboxEnabled: props.skyboxEnabled,
                wireframeEnabled: props.wireframeEnabled,
                optimizedAssetUrl: props.optimizedAssetUrl,
                onSceneInfoChange: props.onSceneInfoChange,
                onSourceAssetLoaded: props.onSourceAssetLoaded,
            });
        }
    };

    return (
        <div
            className={"viewerCanvasRoot" + (isDragActive ? " isDragActive" : "")}
            onDragEnter={(event) => {
                event.preventDefault();
                setIsDragActive(true);
            }}
            onDragOver={(event) => {
                event.preventDefault();
                if (!isDragActive) {
                    setIsDragActive(true);
                }
            }}
            onDragLeave={(event) => {
                event.preventDefault();
                if (event.currentTarget === event.target) {
                    setIsDragActive(false);
                }
            }}
            onDrop={handleDrop}
        >
            <canvas ref={canvasRef} className="viewerCanvas" />
            <div className="viewerSplitLabels">
                <span>Source</span>
                <span>Optimized</span>
            </div>
            <div className="viewerOverlay">
                <span>Drop `.glb`, `.gltf`, or texture files here</span>
            </div>
        </div>
    );
});

function createPreviewScene(engine: Engine, canvas: HTMLCanvasElement): Scene {
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.04, 0.06, 0.1, 1);

    const camera = new ArcRotateCamera("camera", -Math.PI / 2, 1.15, 7, Vector3.Zero(), scene);
    camera.attachControl(canvas, true);
    camera.wheelDeltaPercentage = 0.01;
    camera.pinchDeltaPercentage = 0.01;

    new HemisphericLight("light", new Vector3(0.5, 1, 0.2), scene);

    return scene;
}

function setupSplitView(scene: Scene, canvas: HTMLCanvasElement, secondaryCameraRef: MutableRefObject<ArcRotateCamera | null>) {
    if (!scene.activeCamera) {
        scene.createDefaultCamera(true);
    }

    const primaryCamera = scene.activeCamera as ArcRotateCamera;
    primaryCamera.attachControl(canvas, true);
    primaryCamera.viewport = new Viewport(0, 0, 0.5, 1);
    primaryCamera.layerMask = SOURCE_LAYER_MASK;

    const secondaryCamera = primaryCamera.clone("optimized-camera") as ArcRotateCamera;
    secondaryCamera.viewport = new Viewport(0.5, 0, 0.5, 1);
    secondaryCamera.layerMask = OPTIMIZED_LAYER_MASK;
    secondaryCamera.attachControl(canvas, false);

    scene.activeCameras = [primaryCamera, secondaryCamera];
    secondaryCameraRef.current = secondaryCamera;

    scene.onBeforeCameraRenderObservable.add(() => {
        secondaryCamera.alpha = primaryCamera.alpha;
        secondaryCamera.beta = primaryCamera.beta;
        secondaryCamera.radius = primaryCamera.radius;
        secondaryCamera.target.copyFrom(primaryCamera.target);
    });
}

function applyWireframe(scene: Scene, enabled: boolean) {
    scene.forceWireframe = enabled;
}

function applyEnvironment(
    scene: Scene,
    environment: EnvironmentPreset,
    skyboxEnabled: boolean,
    sourceSkyboxRef: MutableRefObject<Mesh | null>,
    optimizedSkyboxRef: MutableRefObject<Mesh | null>,
    environmentPathRef: MutableRefObject<string | null>
) {
    if (optimizedSkyboxRef.current) {
        optimizedSkyboxRef.current.dispose(false, true);
        optimizedSkyboxRef.current = null;
    }

    if (sourceSkyboxRef.current) {
        sourceSkyboxRef.current.dispose(false, true);
        sourceSkyboxRef.current = null;
    }

    if (scene.environmentTexture && environmentPathRef.current !== environment.path) {
        scene.environmentTexture.dispose();
        scene.environmentTexture = null;
    }

    if (!scene.environmentTexture || environmentPathRef.current !== environment.path) {
        scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(environment.path, scene);
        environmentPathRef.current = environment.path;
    }

    if (skyboxEnabled && scene.environmentTexture) {
        const skybox = scene.createDefaultSkybox(scene.environmentTexture, true, 1000, 0.25, false);
        if (skybox) {
            skybox.layerMask = SOURCE_LAYER_MASK;
            sourceSkyboxRef.current = skybox;

            const optimizedSkybox = skybox.clone("optimized-skybox") as Mesh | null;
            if (optimizedSkybox) {
                optimizedSkybox.layerMask = OPTIMIZED_LAYER_MASK;
                optimizedSkyboxRef.current = optimizedSkybox;
            }
        }
    }
}

async function syncOptimizedAsset(scene: Scene, optimizedAssetUrl: string | null, optimizedMeshesRef: MutableRefObject<AbstractMesh[]>) {
    for (const mesh of optimizedMeshesRef.current) {
        mesh.dispose(false, true);
    }
        optimizedMeshesRef.current = [];

    if (!optimizedAssetUrl) {
        return;
    }

    const importResult = await SceneLoader.ImportMeshAsync("", "", optimizedAssetUrl, scene, undefined, ".glb");
    for (const mesh of importResult.meshes) {
        mesh.layerMask = OPTIMIZED_LAYER_MASK;
    }
    optimizedMeshesRef.current = importResult.meshes;
}

function applySourceLayerMask(scene: Scene) {
    for (const mesh of scene.meshes) {
        if (mesh.layerMask !== OPTIMIZED_LAYER_MASK) {
            mesh.layerMask = SOURCE_LAYER_MASK;
        }
    }
}

async function loadFilesIntoViewer(
    files: File[],
    context: {
        engineRef: MutableRefObject<Engine | null>;
        sceneRef: MutableRefObject<Scene | null>;
        canvasRef: MutableRefObject<HTMLCanvasElement | null>;
        loadedAssetRef: MutableRefObject<LoadedAssetInfo | null>;
        optimizedMeshesRef: MutableRefObject<AbstractMesh[]>;
        sourceSkyboxRef: MutableRefObject<Mesh | null>;
        optimizedSkyboxRef: MutableRefObject<Mesh | null>;
        environmentPathRef: MutableRefObject<string | null>;
        secondaryCameraRef: MutableRefObject<ArcRotateCamera | null>;
        compareOverlayRef: MutableRefObject<Layer | null>;
        environment: EnvironmentPreset;
        skyboxEnabled: boolean;
        wireframeEnabled: boolean;
        optimizedAssetUrl: string | null;
        onSceneInfoChange: (info: ViewerSceneInfo) => void;
        onSourceAssetLoaded?: () => void;
    }
) {
    const engine = context.engineRef.current;
    const canvas = context.canvasRef.current;
    if (!engine || !canvas) {
        return;
    }

    const namedFiles = files.map((file) => {
        const extended = file as File & { correctName?: string };
        extended.correctName = getDisplayName(file);
        return extended;
    });

    const sceneFile = getSceneFile(namedFiles);
    const firstFile = namedFiles[0];
    context.onSourceAssetLoaded?.();
    context.onSceneInfoChange({
        sourceLabel: sceneFile ? getDisplayName(sceneFile) : getDisplayName(firstFile),
        message: `Loading ${namedFiles.length} file${namedFiles.length === 1 ? "" : "s"}...`,
    });

    try {
        engine.clearInternalTexturesCache();
        const previousScene = context.sceneRef.current;
        if (context.compareOverlayRef.current) {
            context.compareOverlayRef.current.dispose();
            context.compareOverlayRef.current = null;
        }

        let nextScene: Scene;
        if (!sceneFile && namedFiles.length === 1 && isTextureAsset(getDisplayName(firstFile))) {
            nextScene = createTexturePreviewScene(engine, firstFile);
            context.loadedAssetRef.current = {
                primaryFileName: getDisplayName(firstFile),
                files: namedFiles,
            };
        } else {
            const filesToLoad = FilesInput.FilesToLoad as Record<string, File>;
            for (const key of Object.keys(filesToLoad)) {
                delete filesToLoad[key];
            }
            for (const file of namedFiles) {
                filesToLoad[getDisplayName(file)] = file;
            }

            const sceneAsset = sceneFile ?? firstFile;
            nextScene = await SceneLoader.LoadAsync("file:", sceneAsset, engine);
            context.loadedAssetRef.current = {
                primaryFileName: getDisplayName(sceneAsset),
                files: namedFiles,
            };
        }

        if (previousScene && previousScene !== nextScene) {
            previousScene.dispose();
        }

        context.sceneRef.current = nextScene;
        prepareScene(nextScene, canvas, sceneFile ? getDisplayName(sceneFile) : getDisplayName(firstFile), context.secondaryCameraRef);
        applySourceLayerMask(nextScene);
        context.environmentPathRef.current = null;
        applyEnvironment(nextScene, context.environment, context.skyboxEnabled, context.sourceSkyboxRef, context.optimizedSkyboxRef, context.environmentPathRef);
        applyWireframe(nextScene, context.wireframeEnabled);

        if (context.optimizedAssetUrl) {
            await syncOptimizedAsset(nextScene, context.optimizedAssetUrl, context.optimizedMeshesRef);
        }

        context.onSceneInfoChange({
            sourceLabel: sceneFile ? getDisplayName(sceneFile) : getDisplayName(firstFile),
            message: "Scene loaded. Single-canvas compare mode is active with split viewports.",
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown loading error";
        context.onSceneInfoChange({
            sourceLabel: "Load Error",
            message,
        });
    }
}

function prepareScene(scene: Scene, canvas: HTMLCanvasElement, sourceName: string, secondaryCameraRef: MutableRefObject<ArcRotateCamera | null>) {
    scene.clearColor = new Color4(0.04, 0.06, 0.1, 1);

    if (!scene.activeCamera) {
        scene.createDefaultCamera(true);
    }

    const activeCamera = scene.activeCamera as ArcRotateCamera | null;
    if (activeCamera) {
        if (sourceName.toLowerCase().endsWith(".gltf") || sourceName.toLowerCase().endsWith(".glb")) {
            activeCamera.alpha += Math.PI;
        }

        activeCamera.attachControl(canvas, true);
        activeCamera.useFramingBehavior = true;
        activeCamera.wheelDeltaPercentage = 0.01;
        activeCamera.pinchDeltaPercentage = 0.01;

        const framingBehavior = activeCamera.getBehaviorByName("Framing") as FramingBehavior | null;
        if (framingBehavior && scene.meshes.length) {
            framingBehavior.framingTime = 0;
            framingBehavior.elevationReturnTime = -1;
            const worldExtends = scene.getWorldExtends((mesh) => mesh.isVisible && mesh.isEnabled());
            framingBehavior.zoomOnBoundingInfo(worldExtends.min, worldExtends.max);
        }

        setupSplitView(scene, canvas, secondaryCameraRef);
    }

    let hasPbr = false;
    for (const material of scene.materials) {
        if (material instanceof PBRBaseMaterial) {
            hasPbr = true;
            break;
        }
    }

    if (!hasPbr && !scene.lights.length) {
        scene.createDefaultLight();
    }
}

function createTexturePreviewScene(engine: Engine, textureFile: File): Scene {
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.04, 0.06, 0.1, 1);
    const camera = new ArcRotateCamera("texture-camera", -Math.PI / 2, Math.PI / 2, 2, Vector3.Zero(), scene);
    const canvas = engine.getRenderingCanvas();
    if (canvas) {
        camera.attachControl(canvas, true);
    }

    const plane = MeshBuilder.CreatePlane("texture-plane", { size: 1.5 }, scene);
    const material = new StandardMaterial("preview-material", scene);
    const textureUrl = URL.createObjectURL(textureFile);
    const texture = new Texture(textureUrl, scene, false, false, Texture.NEAREST_LINEAR, () => {
        URL.revokeObjectURL(textureUrl);
    }, () => {
        URL.revokeObjectURL(textureUrl);
    });
    texture.gammaSpace = true;
    texture.hasAlpha = true;
    texture.wrapU = Texture.CLAMP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.disableLighting = true;
    plane.material = material;
    scene.onDisposeObservable.addOnce(() => {
        URL.revokeObjectURL(textureUrl);
    });

    return scene;
}

function showCompareOverlay(scene: Scene, diffDataUrl: string, compareOverlayRef: MutableRefObject<Layer | null>) {
    if (compareOverlayRef.current) {
        compareOverlayRef.current.dispose();
        compareOverlayRef.current = null;
    }

    const overlay = new Layer("compare-overlay", diffDataUrl, scene, false);
    overlay.layerMask = OPTIMIZED_LAYER_MASK;
    compareOverlayRef.current = overlay;

    scene.onPointerObservable.addOnce(() => {
        setTimeout(() => {
            if (compareOverlayRef.current === overlay) {
                compareOverlayRef.current.dispose();
                compareOverlayRef.current = null;
            } else {
                overlay.dispose();
            }
        }, 3000);
    });
}
