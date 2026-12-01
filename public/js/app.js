const MAX_FILE_SIZE = 1000 * 1024 * 1024;

const elements = {
    dropZone: document.getElementById("dropZone"),
    fileInput: document.getElementById("fileInput"),
    selectedFile: document.getElementById("selectedFile"),
    fileName: document.getElementById("fileName"),
    fileSize: document.getElementById("fileSize"),
    removeFile: document.getElementById("removeFile"),
    uploadButton: document.getElementById("uploadButton"),
    progressSection: document.getElementById("progressSection"),
    progressLabel: document.getElementById("progressLabel"),
    progressPercent: document.getElementById("progressPercent"),
    progressBar: document.getElementById("progressBar"),
    progressFill: document.getElementById("progressFill"),
    errorMessage: document.getElementById("errorMessage"),
    successPanel: document.getElementById("successPanel"),
    downloadLink: document.getElementById("downloadLink"),
    copyButton: document.getElementById("copyButton"),
    countdown: document.getElementById("countdown"),
    expirationNote: document.getElementById("expirationNote"),
    uploadAnother: document.getElementById("uploadAnother")
};

let selectedFile = null;
let countdownTimer = null;
let uploading = false;

function formatSize(bytes) {
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    if (bytes < 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove("hidden");
}

function clearError() {
    elements.errorMessage.textContent = "";
    elements.errorMessage.classList.add("hidden");
}

function selectFile(file) {
    if (uploading) return;

    clearError();

    if (!file) return;

    if (file.size === 0) {
        showError("Empty files cannot be uploaded.");
        return;
    }

    if (file.size > MAX_FILE_SIZE) {
        showError("The selected file exceeds the 1 GB limit.");
        return;
    }

    selectedFile = file;

    elements.fileName.textContent = file.name;
    elements.fileSize.textContent = formatSize(file.size);

    elements.selectedFile.classList.remove("hidden");
    elements.uploadButton.disabled = false;
    elements.dropZone.classList.add("hidden");
}

function resetProgress() {
    elements.progressFill.style.width = "0%";
    elements.progressPercent.textContent = "0%";
    elements.progressBar.setAttribute("aria-valuenow", "0");
}

function resetInterface() {
    if (uploading) return;

    clearInterval(countdownTimer);
    countdownTimer = null;

    selectedFile = null;

    elements.fileInput.value = "";
    elements.selectedFile.classList.add("hidden");
    elements.successPanel.classList.add("hidden");
    elements.progressSection.classList.add("hidden");
    elements.dropZone.classList.remove("hidden");

    elements.uploadButton.classList.remove("hidden");
    elements.uploadButton.disabled = true;

    clearError();
    resetProgress();
}

function startCountdown(expirationTime) {
    clearInterval(countdownTimer);

    function updateCountdown() {
        const remaining = Math.max(
            0,
            expirationTime - Date.now()
        );

        const hours = Math.floor(remaining / 3600000);
        const minutes = Math.floor((remaining % 3600000) / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);

        elements.countdown.textContent = [
            hours,
            minutes,
            seconds
        ].map(value => String(value).padStart(2, "0")).join(":");

        if (remaining <= 0) {
            clearInterval(countdownTimer);
            countdownTimer = null;

            elements.countdown.textContent = "EXPIRED";

            elements.expirationNote.textContent =
                "This download link has expired. The file is no longer available.";

            elements.downloadLink.value = "";
            elements.copyButton.disabled = true;
            elements.copyButton.textContent = "Expired";
        }
    }

    updateCountdown();

    countdownTimer = setInterval(updateCountdown, 1000);
}

function showSuccess(file) {
    const absoluteUrl = new URL(
        file.downloadUrl,
        window.location.origin
    ).href;

    elements.downloadLink.value = absoluteUrl;

    elements.copyButton.disabled = false;
    elements.copyButton.textContent = "Copy link";

    elements.selectedFile.classList.add("hidden");
    elements.progressSection.classList.add("hidden");
    elements.uploadButton.classList.add("hidden");

    elements.successPanel.classList.remove("hidden");

    startCountdown(Date.parse(file.expiresAt));
}

function uploadFile() {
    if (!selectedFile || uploading) return;

    uploading = true;
    clearError();

    elements.uploadButton.disabled = true;
    elements.removeFile.disabled = true;
    elements.progressSection.classList.remove("hidden");
    elements.progressLabel.textContent = "Uploading...";
    elements.progressPercent.textContent = "0%";

    const formData = new FormData();
    formData.append("file", selectedFile);

    const xhr = new XMLHttpRequest();

    xhr.open("POST", "/api/upload");
    xhr.timeout = 60 * 60 * 1000;

    xhr.upload.addEventListener("progress", (event) => {
        if (!event.lengthComputable) return;

        const percentage = Math.min(
            100,
            Math.round((event.loaded / event.total) * 100)
        );

        elements.progressFill.style.width = `${percentage}%`;
        elements.progressPercent.textContent = `${percentage}%`;

        elements.progressBar.setAttribute(
            "aria-valuenow",
            String(percentage)
        );

        elements.progressLabel.textContent =
            percentage === 100 ? "Processing file..." : "Uploading...";
    });

    xhr.addEventListener("load", () => {
        uploading = false;
        elements.removeFile.disabled = false;

        let response;

        try {
            response = JSON.parse(xhr.responseText);
        } catch {
            showError("The server returned an invalid response.");
            elements.progressSection.classList.add("hidden");
            elements.uploadButton.disabled = false;
            return;
        }

        if (xhr.status !== 201 || !response.success) {
            showError(response.error || "Upload failed.");
            elements.progressSection.classList.add("hidden");
            elements.uploadButton.disabled = false;
            return;
        }

        elements.progressFill.style.width = "100%";
        elements.progressPercent.textContent = "100%";
        elements.progressLabel.textContent = "Upload complete";

        showSuccess(response.file);
    });

    xhr.addEventListener("error", () => {
        uploading = false;
        elements.removeFile.disabled = false;
        elements.progressSection.classList.add("hidden");
        elements.uploadButton.disabled = false;

        showError("Network error. Please check your connection and try again.");
    });

    xhr.addEventListener("timeout", () => {
        uploading = false;
        elements.removeFile.disabled = false;
        elements.progressSection.classList.add("hidden");
        elements.uploadButton.disabled = false;

        showError("Upload timed out. Please try again.");
    });

    xhr.addEventListener("abort", () => {
        uploading = false;
        elements.removeFile.disabled = false;
        elements.progressSection.classList.add("hidden");
        elements.uploadButton.disabled = false;
    });

    xhr.send(formData);
}

elements.dropZone.addEventListener("click", () => {
    elements.fileInput.click();
});

elements.dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        elements.fileInput.click();
    }
});

elements.fileInput.addEventListener("change", (event) => {
    selectFile(event.target.files[0]);
});

elements.removeFile.addEventListener("click", resetInterface);

elements.uploadButton.addEventListener("click", uploadFile);

elements.uploadAnother.addEventListener("click", resetInterface);

elements.dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropZone.classList.add("drag-over");
});

elements.dropZone.addEventListener("dragleave", (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("drag-over");
});

elements.dropZone.addEventListener("drop", (event) => {
    event.preventDefault();

    elements.dropZone.classList.remove("drag-over");

    const file = event.dataTransfer.files[0];

    if (event.dataTransfer.files.length > 1) {
        showError("Please upload one file at a time.");
        return;
    }

    selectFile(file);
});

elements.copyButton.addEventListener("click", async () => {
    if (!elements.downloadLink.value) return;

    try {
        await navigator.clipboard.writeText(
            elements.downloadLink.value
        );

        elements.copyButton.textContent = "Copied!";

        setTimeout(() => {
            if (elements.copyButton.disabled) return;
            elements.copyButton.textContent = "Copy link";
        }, 2000);
    } catch {
        elements.downloadLink.select();

        const copied = document.execCommand("copy");

        elements.copyButton.textContent =
            copied ? "Copied!" : "Select and copy";

        elements.downloadLink.setSelectionRange(0, 0);
    }
});

document.getElementById("currentYear").textContent =
    new Date().getFullYear();
