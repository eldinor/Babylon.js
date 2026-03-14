import { useEffect, useRef } from "react";
import {
    ArcRotateCamera,
    Color4,
    CubeTexture,
    Engine,
    FramingBehavior,
    HemisphericLight,
    Mesh,
    MeshBuilder,
    PBRBaseMaterial,
    Scene,
    SceneLoader,
    Vector3,
} from "@newsandbox/babylonjs-core";
import "@newsandbox/babylonjs-loaders/glTF";
import type { EnvironmentPreset } from "../app/environmentPresets";
import "./OptimizedPreviewCanvas.css";

interface OptimizedPreviewCanvasProps {
    assetUrl: string | null;
    environment: EnvironmentPreset;
    skyboxEnabled: boolean;
    wireframeEnabled: boolean;
}

export function OptimizedPreviewCanvas(props: OptimizedPreviewCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const sceneRef = useRef<Scene | null>(null);
    const skyboxRef = useRef<Mesh | null>(null);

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

        const scene = createEmptyPreviewScene(engine, canvas);
        sceneRef.current = scene;
        applyEnvironment(scene, props.environment, props.skyboxEnabled, skyboxRef);
        scene.forceWireframe = props.wireframeEnabled;

        engine.runRenderLoop(() => {
            sceneRef.current?.render();
        });

        const handleResize = () => engine.resize();
        window.addEventListener("resize", handleResize);

        return () => {
            window.removeEventListener("resize", handleResize);
            sceneRef.current?.dispose();
            sceneRef.current = null;
            engineRef.current = null;
            engine.dispose();
        };
    }, []);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return;
        }

        applyEnvironment(scene, props.environment, props.skyboxEnabled, skyboxRef);
    }, [props.environment, props.skyboxEnabled]);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return;
        }
        scene.forceWireframe = props.wireframeEnabled;
    }, [props.wireframeEnabled]);

    useEffect(() => {
        const engine = engineRef.current;
        const canvas = canvasRef.current;
        if (!engine || !canvas) {
            return;
        }

        let disposed = false;

        const load = async () => {
            const scene = sceneRef.current;
            if (!scene) {
                return;
            }

            scene.dispose();

            if (!props.assetUrl) {
                if (!disposed) {
                    const nextScene = createEmptyPreviewScene(engine, canvas);
                    sceneRef.current = nextScene;
                    applyEnvironment(nextScene, props.environment, props.skyboxEnabled, skyboxRef);
                    nextScene.forceWireframe = props.wireframeEnabled;
                }
                return;
            }

            try {
                const nextScene = await SceneLoader.LoadAsync("", props.assetUrl, engine);
                if (disposed) {
                    nextScene.dispose();
                    return;
                }

                sceneRef.current = nextScene;
                prepareLoadedScene(nextScene, canvas);
                applyEnvironment(nextScene, props.environment, props.skyboxEnabled, skyboxRef);
                nextScene.forceWireframe = props.wireframeEnabled;
            } catch {
                if (!disposed) {
                    const fallbackScene = createEmptyPreviewScene(engine, canvas);
                    sceneRef.current = fallbackScene;
                    applyEnvironment(fallbackScene, props.environment, props.skyboxEnabled, skyboxRef);
                    fallbackScene.forceWireframe = props.wireframeEnabled;
                }
            }
        };

        void load();

        return () => {
            disposed = true;
        };
    }, [props.assetUrl, props.environment, props.skyboxEnabled, props.wireframeEnabled]);

    return (
        <div className="optimizedPreviewFrame">
            <canvas ref={canvasRef} className="optimizedPreviewCanvas" />
            <div className="optimizedPreviewOverlay">
                <span>{props.assetUrl ? "Optimized preview" : "Optimized preview will appear here after running optimization"}</span>
            </div>
        </div>
    );
}

function createEmptyPreviewScene(engine: Engine, canvas: HTMLCanvasElement): Scene {
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.04, 0.06, 0.1, 1);

    const camera = new ArcRotateCamera("optimized-camera", -Math.PI / 2, 1.15, 7, Vector3.Zero(), scene);
    camera.attachControl(canvas, true);
    camera.wheelDeltaPercentage = 0.01;
    camera.pinchDeltaPercentage = 0.01;

    new HemisphericLight("optimized-light", new Vector3(0.5, 1, 0.2), scene);
    const box = MeshBuilder.CreateBox("optimized-preview-box", { size: 2 }, scene);
    box.position.y = 1.1;
    scene.onBeforeRenderObservable.add(() => {
        box.rotation.y += 0.004;
    });
    MeshBuilder.CreateGround("optimized-ground", { width: 8, height: 8 }, scene);

    return scene;
}

function prepareLoadedScene(scene: Scene, canvas: HTMLCanvasElement) {
    scene.clearColor = new Color4(0.04, 0.06, 0.1, 1);

    if (!scene.activeCamera) {
        scene.createDefaultCamera(true);
    }

    const activeCamera = scene.activeCamera as ArcRotateCamera | null;
    if (activeCamera) {
        activeCamera.alpha += Math.PI;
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

function applyEnvironment(scene: Scene, environment: EnvironmentPreset, skyboxEnabled: boolean, skyboxRef: React.MutableRefObject<Mesh | null>) {
    if (skyboxRef.current) {
        skyboxRef.current.dispose(false, true);
        skyboxRef.current = null;
    }

    if (scene.environmentTexture) {
        scene.environmentTexture.dispose();
        scene.environmentTexture = null;
    }

    scene.environmentTexture = CubeTexture.CreateFromPrefilteredData(environment.path, scene);

    if (skyboxEnabled && scene.environmentTexture) {
        const skybox = scene.createDefaultSkybox(scene.environmentTexture, true, 1000, 0.25, false);
        if (skybox) {
            skyboxRef.current = skybox;
        }
    }
}
