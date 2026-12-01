import { zoomTransform, type ZoomTransform } from "d3";
import { ERDiagram } from "./diagram";
import { InputModal, ExportModal, ConfirmModal } from "./modal";

const er_diagram = new ERDiagram(
    "svg",
    window.innerWidth,
    document.documentElement.clientHeight
)

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const zoomText = byId('zoom-text');
const downloadDocumentButton = byId('download-json');
const uploadDocumentButton = byId('upload-json-btn');
const newDocumentButton = byId('diagram-new');
const addEntityButton = byId('add-entity');
const undoButton = byId('undo-btn');
const redoButton = byId('redo-btn');
const viewFitContentButton = byId('fit-content');
const backToContentButton = byId('back-to-content');
const exportButton = byId('export-png');
const renameProjectButton = byId('projectname');

const decreaseZoomButton = byId('decrease-zoom');
const increaseZoomButton = byId('increase-zoom');

const modal = byId('modal');
const exportModal = byId('export-modal');
const helpButton = byId('help-btn');
const helpPanel = byId('help-panel');
const emptyState = byId('empty-state');

const IS_MAC = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl";

/* --------------------------------------------------------------------------
 * Diagram wiring
 * ------------------------------------------------------------------------ */

er_diagram.onZoom = function (zoom: number) {
    zoomText.innerText = Math.round(zoom * 100) + "%";
}

window.addEventListener("resize", function () {
    er_diagram.setDimensions(
        window.innerWidth,
        window.innerHeight
    )
});

downloadDocumentButton.addEventListener("click", function () {
    er_diagram.downloadDocument();
});

uploadDocumentButton.addEventListener("click", function () {
    er_diagram.uploadDocument();
});

newDocumentButton.addEventListener("click", function () {
    const confirm = new ConfirmModal({
        title: 'Start a new document?',
        text: 'The current diagram will be discarded. Save it first if you want to keep it.'
    });
    confirm.show().then(confirmed => {
        if (confirmed) {
            er_diagram.clear();
        }
    });
});

increaseZoomButton.addEventListener("click", function () {
    er_diagram.increaseZoom();
});

decreaseZoomButton.addEventListener("click", function () {
    er_diagram.decreaseZoom();
});

zoomText.addEventListener("click", function () {
    // setZoom() maps 0–100 onto the logarithmic 10%–1000% range; 50 is 100%.
    er_diagram.setZoom(50);
});

addEntityButton.addEventListener("click", function () {
    er_diagram.addEntity();
});

byId('empty-add-entity').addEventListener("click", function () {
    er_diagram.addEntity();
});

undoButton.addEventListener("click", function () {
    er_diagram.undo();
});

redoButton.addEventListener("click", function () {
    er_diagram.redo();
});

viewFitContentButton.addEventListener("click", function () {
    er_diagram.fitToContent();
});

backToContentButton.addEventListener("click", function () {
    er_diagram.fitToContent();
});

function openExportDialog(): void {
    if (isShown(exportModal)) return;
    er_diagram.getRenderPreview().then(dataUrl => {
        const exp = new ExportModal({ imageSrc: dataUrl });
        exp.show().then(opts => {
            if (opts) {
                switch (opts.format) {
                    case 'png':
                        er_diagram.renderImage('png', 1, opts.scale, opts.transparent);
                        break;
                    case 'jpeg':
                        er_diagram.renderImage('jpeg', opts.quality, opts.scale, false);
                        break;
                    case 'webp':
                        er_diagram.renderImage('webp', opts.quality, opts.scale, opts.transparent);
                        break;
                    case 'svg':
                        er_diagram.renderSVG();
                        break;
                }
            }
        });
        exportModal.focus();
    });
}

exportButton.addEventListener("click", openExportDialog);

renameProjectButton.addEventListener("click", function () {
    const input = new InputModal({
        title: 'Rename document',
        text: 'The name is used for saved and exported files.',
        placeholder: 'Untitled',
        defaultValue: er_diagram.getName()
    });
    input.show().then(value => {
        if (value) {
            er_diagram.setName(value);
        }
    });
});

/* --------------------------------------------------------------------------
 * Dotted canvas grid that follows pan & zoom
 * ------------------------------------------------------------------------ */

const GRID_BASE = 24;

function updateGrid(t: ZoomTransform): void {
    let size = GRID_BASE * t.k;
    // Keep the dot density comfortable at extreme zoom levels.
    while (size < 14) size *= 2;
    while (size > 72) size /= 2;
    const style = document.body.style;
    style.setProperty("--grid-size", `${size}px`);
    style.setProperty("--grid-x", `${t.x}px`);
    style.setProperty("--grid-y", `${t.y}px`);
}

er_diagram.zoom.on("zoom.grid", event => updateGrid(event.transform));
updateGrid(zoomTransform(er_diagram.svg.node()!));

/* --------------------------------------------------------------------------
 * Empty state
 * ------------------------------------------------------------------------ */

function updateEmptyState(): void {
    emptyState.hidden = er_diagram.gNodes.node()!.childElementCount > 0;
}

new MutationObserver(updateEmptyState).observe(er_diagram.gNodes.node()!, { childList: true });
updateEmptyState();

/* --------------------------------------------------------------------------
 * Help panel
 * ------------------------------------------------------------------------ */

function setHelpOpen(open: boolean): void {
    helpPanel.hidden = !open;
    helpButton.setAttribute("aria-expanded", String(open));
}

helpButton.addEventListener("click", () => setHelpOpen(helpPanel.hidden !== false));
byId('help-close').addEventListener("click", () => setHelpOpen(false));
document.querySelectorAll<HTMLElement>("kbd.mod").forEach(k => k.textContent = MOD_LABEL);

/* --------------------------------------------------------------------------
 * Tooltips (mouse only)
 * ------------------------------------------------------------------------ */

const tooltip = byId('tooltip');
let tooltipTimer: ReturnType<typeof setTimeout> | null = null;
let tooltipLastHidden = 0;

function renderTooltip(target: HTMLElement): void {
    tooltip.replaceChildren(document.createTextNode(target.dataset.tooltip ?? ""));
    const keys = target.dataset.kbd?.split(" ").filter(Boolean) ?? [];
    if (keys.length) {
        const group = document.createElement("span");
        keys.forEach(key => {
            const kbd = document.createElement("kbd");
            kbd.textContent = key === "mod" ? MOD_LABEL : key;
            group.appendChild(kbd);
        });
        tooltip.appendChild(group);
    }
    tooltip.hidden = false;

    const r = target.getBoundingClientRect();
    const tw = tooltip.offsetWidth;
    const th = tooltip.offsetHeight;
    const gap = 8;
    const below = r.top < window.innerHeight / 2;
    const top = below ? r.bottom + gap : r.top - th - gap;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
    tooltip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function hideTooltip(): void {
    if (tooltipTimer) clearTimeout(tooltipTimer);
    tooltipTimer = null;
    if (!tooltip.hidden) tooltipLastHidden = Date.now();
    tooltip.hidden = true;
}

document.querySelectorAll<HTMLElement>("[data-tooltip]").forEach(el => {
    el.addEventListener("pointerenter", e => {
        if (e.pointerType !== "mouse") return;
        hideTooltip();
        // Show instantly when moving between toolbar buttons.
        const delay = Date.now() - tooltipLastHidden < 400 ? 0 : 450;
        tooltipTimer = setTimeout(() => renderTooltip(el), delay);
    });
    el.addEventListener("pointerleave", hideTooltip);
    el.addEventListener("pointerdown", hideTooltip);
});

/* --------------------------------------------------------------------------
 * Keyboard
 * ------------------------------------------------------------------------ */

function isShown(el: HTMLElement): boolean {
    return el.style.display === "block";
}

function isEditingText(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

// Div-based buttons (document name, zoom level) respond to Enter/Space.
document.querySelectorAll<HTMLElement>('[role="button"]').forEach(el => {
    el.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            el.click();
        }
    });
});

document.addEventListener("keydown", e => {
    // Dialogs capture the keyboard while open.
    if (isShown(modal)) {
        if (e.key === "Escape") {
            e.preventDefault();
            byId('modal-cancel').click();
        } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
            e.preventDefault();
            byId('modal-confirm').click();
        }
        return;
    }
    if (isShown(exportModal)) {
        if (e.key === "Escape") {
            e.preventDefault();
            byId('export-close').click();
        }
        return;
    }

    if (e.key === "Escape") {
        hideTooltip();
        if (!helpPanel.hidden) setHelpOpen(false);
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body) active.blur();
        return;
    }

    if (isEditingText(e.target) || e.repeat && e.key.toLowerCase() !== "z") return;

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && !e.altKey) {
        let handled = true;
        if (key === "z" && e.shiftKey) er_diagram.redo();
        else if (key === "z") er_diagram.undo();
        else if (key === "y") er_diagram.redo();
        else if (key === "s") er_diagram.downloadDocument();
        else if (key === "o") er_diagram.uploadDocument();
        else if (key === "e") openExportDialog();
        else handled = false;
        if (handled) e.preventDefault();
        return;
    }
    if (mod || e.altKey) return;

    let handled = true;
    if (e.shiftKey && e.code === "Digit1") er_diagram.fitToContent();
    else if (e.shiftKey && e.code === "Digit0") er_diagram.setZoom(50);
    else if (key === "+" || key === "=") er_diagram.increaseZoom();
    else if (key === "-" || key === "_") er_diagram.decreaseZoom();
    else if (key === "?") setHelpOpen(helpPanel.hidden !== false);
    else if (key === "e" && !e.shiftKey) er_diagram.addEntity();
    else handled = false;
    if (handled) e.preventDefault();
});
