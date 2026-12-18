export function operationWindowGuidance(type, processingDriver) {
    if (processingDriver === "queue") {
        if (type === "import") {
            return "This import will continue in the background. You can close this window and return later.";
        }

        return "This export will continue in the background. Keep this window open if you want the file to download automatically.";
    }

    if (type === "import") {
        return "Keep this window open while records are imported. If you close it, the import will pause and resume when you return.";
    }

    return "Keep this window open until your file has downloaded.";
}
