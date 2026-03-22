import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: [
            {
                find: /^@babylonjs\/core(\/.*)?$/,
                replacement: "@newsandbox/babylonjs-core$1",
            },
            {
                find: /^@babylonjs\/loaders(\/.*)?$/,
                replacement: "@newsandbox/babylonjs-loaders$1",
            },
            {
                find: /^@babylonjs\/inspector(\/.*)?$/,
                replacement: "@newsandbox/babylonjs-inspector$1",
            },
        ],
    },
    server: {
        port: 1340,
    },
});
