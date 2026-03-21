import { useEffect, useMemo, useRef, useState } from "react";
import type { AppStatus, ScreenshotCompareState } from "./model";
import { DEFAULT_SETTINGS } from "./defaultSettings";
import { usePersistentSettings } from "./usePersistentSettings";
import { SettingsPanel } from "../components/SettingsPanel";
import { ViewerCanvas, type ViewerCanvasHandle } from "../components/ViewerCanvas";
import { ENVIRONMENT_PRESETS } from "./environmentPresets";
import { optimizeLoadedAsset } from "./optimizer";
import "./App.css";

const INITIAL_STATUS: AppStatus = {
    sourceLabel: "Awaiting file import",
    optimizedLabel: "Converted Size",
    message: "Open a scene or drop files onto the render area.",
    warning: "",
};

export function App() {
    const { settings, setSettings, resetSettings } = usePersistentSettings();
    const [status, setStatus] = useState<AppStatus>(INITIAL_STATUS);
    const [selectedEnvironmentId, setSelectedEnvironmentId] = useState(ENVIRONMENT_PRESETS[0].id);
    const [skyboxEnabled, setSkyboxEnabled] = useState(true);
    const [wireframeEnabled, setWireframeEnabled] = useState(false);
    const [optimizedObjectUrl, setOptimizedObjectUrl] = useState<string | null>(null);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [compareState, setCompareState] = useState<ScreenshotCompareState | null>(null);
    const [isComparing, setIsComparing] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [helpOpen, setHelpOpen] = useState(false);
    const viewerRef = useRef<ViewerCanvasHandle | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const textureModeLabel = useMemo(() => {
        return {
            keep: "Keep Original",
            webp: "WEBP",
            png: "PNG",
            "ktx2-uastc": "KTX2 UASTC",
            "ktx2-etc1s": "KTX2 ETC1S",
            "ktx2-mix": "KTX2 MIX",
            "ktx2-user": "KTX2 USER",
        }[settings.textureMode];
    }, [settings.textureMode]);

    const selectedEnvironment = useMemo(() => {
        return ENVIRONMENT_PRESETS.find((preset) => preset.id === selectedEnvironmentId) ?? ENVIRONMENT_PRESETS[0];
    }, [selectedEnvironmentId]);

    useEffect(() => {
        return () => {
            if (optimizedObjectUrl) {
                URL.revokeObjectURL(optimizedObjectUrl);
            }
        };
    }, [optimizedObjectUrl]);

    const triggerOptimization = async () => {
        const asset = viewerRef.current?.getLoadedAssetInfo();
        if (!asset) {
            setStatus((current) => ({
                ...current,
                message: "Load a `.glb` or `.gltf` file first, then run optimization.",
            }));
            return;
        }

        setIsOptimizing(true);
        setStatus((current) => ({
            ...current,
            message: `Optimizing ${asset.primaryFileName}...`,
            warning: "Optimization currently exports `.glb` output only.",
        }));

        try {
            const result = await optimizeLoadedAsset(asset, settings);
            if (optimizedObjectUrl) {
                URL.revokeObjectURL(optimizedObjectUrl);
            }

            setOptimizedObjectUrl(result.objectUrl);
            setStatus((current) => ({
                ...current,
                optimizedLabel: `${(result.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
                message: "Optimization complete. The optimized GLB is ready to download.",
            }));
        } catch (error) {
            setStatus((current) => ({
                ...current,
                message: error instanceof Error ? error.message : "Optimization failed.",
            }));
        } finally {
            setIsOptimizing(false);
        }
    };

    const downloadOptimizedAsset = () => {
        if (!optimizedObjectUrl) {
            setStatus((current) => ({
                ...current,
                message: "Run optimization first to generate a downloadable GLB.",
            }));
            return;
        }

        const asset = viewerRef.current?.getLoadedAssetInfo();
        const baseName = asset?.primaryFileName.replace(/\.[^/.]+$/, "") ?? "optimized-scene";
        const link = document.createElement("a");
        link.href = optimizedObjectUrl;
        link.download = `${baseName}-opt.glb`;
        link.click();
    };

    const runScreenshotCompare = async () => {
        if (!optimizedObjectUrl) {
            setStatus((current) => ({
                ...current,
                message: "Optimize a GLB first so the compare workflow has an optimized view to measure.",
            }));
            return;
        }

        setIsComparing(true);
        try {
            const result = await viewerRef.current?.compareScreenshots();
            if (!result) {
                return;
            }

            setCompareState({
                mismatchedPixels: result.mismatchedPixels,
                errorPercentage: result.errorPercentage,
                diffDataUrl: result.diffDataUrl,
            });
            setStatus((current) => ({
                ...current,
                message: `Screenshot compare complete: ${result.mismatchedPixels} mismatched pixels, ${result.errorPercentage}% error.`,
            }));
        } catch (error) {
            setStatus((current) => ({
                ...current,
                message: error instanceof Error ? error.message : "Screenshot compare failed.",
            }));
        } finally {
            setIsComparing(false);
        }
    };

    return (
        <div className="appShell">
            <input
                ref={fileInputRef}
                className="hiddenInput"
                type="file"
                multiple
                accept=".glb,.gltf,.png,.jpg,.jpeg,.webp,.ktx,.ktx2"
                onChange={async (event) => {
                    if (event.target.files?.length) {
                        await viewerRef.current?.loadFiles(event.target.files);
                        event.target.value = "";
                    }
                }}
            />

            <header className="topBar">
                <div className="topBarRow">
                    <div className="topColumn">
                        <span className="topMetricLabel">Original Size</span>
                        <strong>{status.sourceLabel}</strong>
                    </div>
                    <div className="topColumn">
                        <span className="topMetricLabel">Converted Size</span>
                        <strong>{status.optimizedLabel}</strong>
                    </div>
                </div>
                <div className="topInfo">{status.message}</div>
                {status.warning ? <div className="topInfoSecondary">{status.warning}</div> : null}
            </header>

            {settingsOpen ? (
                <div className="overlayContainer">
                    <div className="panelOverlay">
                        <div className="overlayHeader">
                            <h2>Settings</h2>
                            <button className="overlayClose" type="button" onClick={() => setSettingsOpen(false)}>
                                Close
                            </button>
                        </div>
                        <SettingsPanel
                            settings={settings}
                            defaultSettings={DEFAULT_SETTINGS}
                            onSettingsChange={setSettings}
                            onExplainStage={(message) =>
                                setStatus((current) => ({
                                    ...current,
                                    message,
                                }))
                            }
                        />
                    </div>
                </div>
            ) : null}

            {helpOpen ? (
                <div className="overlayContainer">
                    <div className="helpOverlay">
                        <div className="overlayHeader">
                            <h2>Help</h2>
                            <button className="overlayClose" type="button" onClick={() => setHelpOpen(false)}>
                                Close
                            </button>
                        </div>
                        <div className="helpContent">
                            <p>Open a scene, adjust settings, run Optimize GLB, then compare or download the result.</p>
                            <h3>Basic Optimization</h3>
                            <p>Dedup, Prune, Flatten, Join, Resample, Weld, Simplify, Quantize, Reorder, Meshopt, and KTX2 texture modes are available from Settings.</p>
                            <h3>Compare View</h3>
                            <p>The left half shows the source scene. The right half shows the optimized GLB. Screenshot compare overlays the diff image on the optimized side.</p>
                            <h3>Files</h3>
                            <p>Use Open or drag files onto the render area. `.glb` and `.gltf` can be optimized, and the app exports `.glb` output.</p>
                        </div>
                    </div>
                </div>
            ) : null}

            <main className="viewerFrame">
                <ViewerCanvas
                    ref={viewerRef}
                    environment={selectedEnvironment}
                    skyboxEnabled={skyboxEnabled}
                    wireframeEnabled={wireframeEnabled}
                    optimizedAssetUrl={optimizedObjectUrl}
                    onSourceAssetLoaded={() => {
                        if (optimizedObjectUrl) {
                            URL.revokeObjectURL(optimizedObjectUrl);
                            setOptimizedObjectUrl(null);
                        }
                        setCompareState(null);
                        setStatus((current) => ({
                            ...current,
                            optimizedLabel: "Converted Size",
                        }));
                    }}
                    onSceneInfoChange={(info) =>
                        setStatus((current) => ({
                            ...current,
                            sourceLabel: info.sourceLabel,
                            message: info.message,
                            optimizedLabel: optimizedObjectUrl ? current.optimizedLabel : "Converted Size",
                        }))
                    }
                />
            </main>

            <footer className="footerBar">
                <div className="footerCluster footerBrand">
                    <div className="brandTitle">New Sandbox</div>
                    <div className="brandMeta">{textureModeLabel}</div>
                </div>

                <div className="footerCluster">
                    <button className="footerButton footerPrimary" type="button" onClick={() => fileInputRef.current?.click()}>
                        Open
                    </button>
                    <label className="footerSelect">
                        <span>Environment</span>
                        <select
                            value={selectedEnvironmentId}
                            onChange={(event) => {
                                const nextId = event.target.value;
                                setSelectedEnvironmentId(nextId);
                                const nextPreset = ENVIRONMENT_PRESETS.find((preset) => preset.id === nextId);
                                setStatus((current) => ({
                                    ...current,
                                    message: `Environment switched to ${nextPreset?.label ?? "Default"}.`,
                                }));
                            }}
                        >
                            {ENVIRONMENT_PRESETS.map((preset) => (
                                <option key={preset.id} value={preset.id}>
                                    {preset.label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button
                        className="footerButton"
                        type="button"
                        onClick={async () => {
                            await viewerRef.current?.toggleInspector();
                        }}
                    >
                        Inspector
                    </button>
                    <button
                        className="footerButton"
                        type="button"
                        onClick={() => {
                            setSkyboxEnabled((current) => {
                                const nextValue = !current;
                                setStatus((statusCurrent) => ({
                                    ...statusCurrent,
                                    message: `Skybox ${nextValue ? "enabled" : "disabled"}.`,
                                }));
                                return nextValue;
                            });
                        }}
                    >
                        {skyboxEnabled ? "Skybox On" : "Skybox Off"}
                    </button>
                    <button
                        className="footerButton"
                        type="button"
                        onClick={() => {
                            setWireframeEnabled((current) => {
                                const nextValue = !current;
                                setStatus((statusCurrent) => ({
                                    ...statusCurrent,
                                    message: `Wireframe ${nextValue ? "enabled" : "disabled"}.`,
                                }));
                                return nextValue;
                            });
                        }}
                    >
                        {wireframeEnabled ? "Solid" : "Wireframe"}
                    </button>
                </div>

                <div className="footerCluster">
                    <button className="footerButton footerAccent" type="button" onClick={triggerOptimization} disabled={isOptimizing}>
                        {isOptimizing ? "Optimizing..." : "Optimize GLB"}
                    </button>
                    <button className="footerButton" type="button" onClick={downloadOptimizedAsset}>
                        Download
                    </button>
                    <button className="footerButton" type="button" onClick={runScreenshotCompare} disabled={isComparing}>
                        {isComparing ? "Comparing..." : "Compare"}
                    </button>
                    <button className="footerButton" type="button" onClick={() => setSettingsOpen((current) => !current)}>
                        Settings
                    </button>
                    <button className="footerButton" type="button" onClick={() => setHelpOpen((current) => !current)}>
                        Help
                    </button>
                    <button
                        className="footerButton"
                        type="button"
                        onClick={() => {
                            resetSettings();
                            setStatus({
                                ...INITIAL_STATUS,
                                message: "Settings restored to defaults.",
                            });
                        }}
                    >
                        Reset
                    </button>
                </div>
            </footer>

            {compareState ? (
                <div className="compareBadge">
                    {compareState.mismatchedPixels} mismatched pixels, {compareState.errorPercentage}% error
                </div>
            ) : null}
        </div>
    );
}
