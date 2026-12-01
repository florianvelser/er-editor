export interface ModalBaseOptions {
    title?: string;
    text?: string;
    onConfirm?: (() => void) | null;
}

abstract class ModalBase<TResult> {
    protected modal: HTMLElement;
    protected titleEl: HTMLElement;
    protected textEl: HTMLElement;
    protected controlContainer: HTMLElement;
    protected cancelBtn: HTMLButtonElement;
    protected confirmBtn: HTMLButtonElement;
    protected backdrop: HTMLElement;
    protected onConfirm: (() => void) | null;
    protected _promiseResolve: ((result: TResult | null) => void) | null = null;

    constructor({ title = "", text = "", onConfirm = null }: ModalBaseOptions) {
        this.modal = document.getElementById("modal")!;
        this.titleEl = this.modal.querySelector("#modal-title")!;
        this.textEl = this.modal.querySelector(".modal-text")!;
        this.controlContainer = this.modal.querySelector(".modal-control")!;
        this.cancelBtn = this.modal.querySelector("#modal-cancel")!;
        this.confirmBtn = this.modal.querySelector("#modal-confirm")!;
        this.backdrop = this.modal.querySelector("#modal-backdrop")!;

        this.titleEl.textContent = title;
        this.textEl.textContent = text;
        this.onConfirm = onConfirm;
        this._promiseResolve = null;

        this._attachCommonEvents();
    }

    private _attachCommonEvents(): void {
        this.cancelBtn.addEventListener("click", () => this._close(null));
        this.backdrop.addEventListener("click", () => this._close(null));
        this.confirmBtn.addEventListener("click", () => this._close(this.getResult()));
    }

    // to be overridden by subclasses
    protected abstract renderControl(): void;

    // to be overridden by subclasses, returns data on confirm
    protected getResult(): TResult | null {
        return null;
    }

    show(): Promise<TResult | null> {
        this.renderControl();
        return new Promise(resolve => {
            this._promiseResolve = resolve;
            this.modal.style.display = "block";
            this.modal.focus();
        });
    }

    protected _close(result: TResult | null): void {
        this.modal.style.display = "none";
        if (this._promiseResolve) {
            this._promiseResolve(result);
            this._promiseResolve = null;
        }
    }
}

export interface SelectModalOptions extends ModalBaseOptions {
    options: string[];
    defaultOption?: string;
}

export class SelectModal extends ModalBase<string> {
    private options: string[];
    private selected: string;
    private control!: HTMLDivElement;
    private indicator!: HTMLDivElement;

    constructor(opts: SelectModalOptions) {
        super(opts);
        this.options = opts.options;
        this.selected = opts.defaultOption || opts.options[0];
    }

    protected renderControl(): void {
        this.controlContainer.innerHTML = "";
        const wrapper = document.createElement("div");
        wrapper.className = "segmented-control";
        wrapper.style.padding = "4px 2px";
        const indicator = document.createElement("div");
        indicator.className = "indicator";
        wrapper.appendChild(indicator);

        this.options.forEach(opt => {
            const seg = document.createElement("div");
            seg.className = "segment";
            seg.textContent = opt;
            seg.dataset.value = opt;
            if (opt === this.selected) seg.classList.add("active");
            seg.addEventListener("click", () => this._select(seg));
            wrapper.insertBefore(seg, indicator);
        });

        this.controlContainer.appendChild(wrapper);
        this.control = wrapper;
        this.indicator = indicator;
    }

    override show(): Promise<string | null> {
        this.renderControl();
        // disable transition for initial render
        this.indicator.style.transition = "none";
        this.modal.style.display = "block";
        this.modal.focus();

        return new Promise(resolve => {
            this._promiseResolve = resolve;
            // position indicator in next frame
            requestAnimationFrame(() => {
                const active = this.control.querySelector<HTMLDivElement>(".segment.active");
                if (active) this._moveIndicator(active);
                // force reflow
                this.indicator.getBoundingClientRect();
                // restore transition
                this.indicator.style.transition = "left 0.3s ease, width 0.3s ease";
            });
        });
    }

    private _select(seg: HTMLDivElement): void {
        const prev = this.control.querySelector(".segment.active");
        if (prev) prev.classList.remove("active");
        seg.classList.add("active");
        this.selected = seg.dataset.value as string;
        this._moveIndicator(seg);
    }

    private _moveIndicator(target: HTMLDivElement): void {
        const style = getComputedStyle(this.control);
        const padL = parseInt(style.paddingLeft);
        const padR = parseInt(style.paddingRight);
        const left = target.offsetLeft + padL;
        const width = target.offsetWidth - padL - padR;
        this.indicator.style.left = left + "px";
        this.indicator.style.width = width + "px";
    }

    protected getResult(): string {
        return this.selected;
    }
}

export interface InputModalOptions extends ModalBaseOptions {
    placeholder?: string;
    defaultValue?: string;
}

export class InputModal extends ModalBase<string> {
    private placeholder: string;
    private defaultValue: string;
    private input!: HTMLInputElement;

    constructor(opts: InputModalOptions) {
        super(opts);
        this.placeholder = opts.placeholder || "";
        this.defaultValue = opts.defaultValue || "";
    }

    protected renderControl(): void {
        this.controlContainer.innerHTML = "";
        const input = document.createElement("input");
        input.type = "text";
        input.className = "input-control";
        input.value = this.defaultValue;
        input.placeholder = this.placeholder;
        input.style.width = "100%";
        input.style.boxSizing = "border-box";
        this.controlContainer.appendChild(input);
        this.input = input;
        // focus
        setTimeout(() => input.focus(), 0);
    }

    protected getResult(): string {
        return this.input.value;
    }
}

export interface ExportModalOptions {
    imageSrc?: string;
}

export interface ExportModalResult {
    transparent: boolean;
    scale: number;
    format: string;
    quality: number;
}

export class ExportModal {
    private modal: HTMLElement;
    private backdrop: HTMLElement;
    private imageEl: HTMLImageElement;
    private transparentCheckbox: HTMLInputElement;
    private scaleControl: HTMLElement;
    private qualityControl: HTMLInputElement;
    private qualityValueEl: HTMLElement;
    private formatButtons: HTMLButtonElement[];
    private indicator: HTMLElement;
    private _promiseResolve: ((result: ExportModalResult | null) => void) | null = null;
    private scale!: number;

    constructor({ imageSrc = "" }: ExportModalOptions) {
        this.modal = document.getElementById("export-modal")!;
        this.backdrop = this.modal.querySelector("#export-backdrop")!;
        this.imageEl = this.modal.querySelector(".export-image")!;
        this.transparentCheckbox = this.modal.querySelector("#opt-transparent")!;
        this.scaleControl = this.modal.querySelector("#opt-scale")!;
        this.qualityControl = this.modal.querySelector("#opt-quality")!;
        this.qualityValueEl = this.modal.querySelector("#opt-quality-value")!;
        this.formatButtons = Array.from(this.modal.querySelectorAll<HTMLButtonElement>(".export-actions .btn"));
        this.indicator = this.scaleControl.querySelector(".indicator")!;
        this._promiseResolve = null;

        // Set initial image source
        this.imageEl.src = imageSrc;

        // Initialize events
        this._attachEvents();

        // Apply initial checkered state
        this._updateCheckered();
    }

    private _attachEvents(): void {
        this.backdrop.addEventListener("click", () => this._close(null));
        this.modal.querySelector("#export-close")?.addEventListener("click", () => this._close(null));
        this.formatButtons.forEach(btn => btn.addEventListener("click", () => {
            const format = btn.dataset.format as string;
            this._close(this._gatherOptions(format));
        }));
        this.scaleControl.querySelectorAll<HTMLElement>(".segment").forEach(seg => {
            seg.addEventListener("click", () => this._selectScale(seg));
        });

        this.transparentCheckbox.addEventListener("change", () => this._updateCheckered());
        this.qualityControl.addEventListener("input", () => this._updateQualityLabel());
    }

    private _updateQualityLabel(): void {
        this.qualityValueEl.textContent = `${this.qualityControl.value}%`;
    }

    private _resetScaleToDefault(): void {
        // Clear active on all segments
        this.scaleControl.querySelectorAll(".segment.active").forEach(seg =>
            seg.classList.remove("active")
        );
        // Activate default 3x
        const defaultSeg = this.scaleControl.querySelector('.segment[data-value="3"]');
        if (defaultSeg) defaultSeg.classList.add("active");
    }

    private _selectScale(seg: HTMLElement): void {
        const current = this.scaleControl.querySelector(".segment.active");
        if (current) current.classList.remove("active");
        seg.classList.add("active");
        this.scale = Number(seg.dataset.value);
        this._animateIndicator(seg);
    }

    private _moveIndicator(target: HTMLElement): void {
        const style = getComputedStyle(this.scaleControl);
        const pad = parseInt(style.paddingLeft, 10);
        this.indicator.style.left = (target.offsetLeft + pad) + "px";
        this.indicator.style.width = (target.offsetWidth - pad * 2) + "px";
    }

    private _animateIndicator(target: HTMLElement): void {
        // Animate using CSS transition
        this._moveIndicator(target);
    }

    private _updateCheckered(): void {
        if (this.transparentCheckbox.checked) {
            this.imageEl.classList.add("checkered");
        } else {
            this.imageEl.classList.remove("checkered");
        }
    }

    private _gatherOptions(format: string): ExportModalResult {
        return {
            transparent: this.transparentCheckbox.checked,
            scale: this.scale,
            format,
            quality: Number(this.qualityControl.value) / 100
        };
    }

    show(): Promise<ExportModalResult | null> {
        // Reset to default on each open
        this._resetScaleToDefault();

        // Show modal
        this.modal.style.display = "block";
        this.transparentCheckbox.checked = false;
        this.imageEl.classList.remove("checkered");
        this.qualityControl.value = "92";
        this._updateQualityLabel();

        // Immediately position indicator without transition
        const active = this.scaleControl.querySelector<HTMLElement>(".segment.active");
        if (active) {
            // Temporarily disable transition
            const originalTransition = this.indicator.style.transition;
            this.indicator.style.transition = "none";

            // Position the indicator
            this._moveIndicator(active);

            // Force reflow to apply changes immediately
            // eslint-disable-next-line no-unused-expressions
            this.indicator.offsetHeight;

            // Restore transition
            this.indicator.style.transition = originalTransition || "left 0.3s ease, width 0.3s ease";

            // Set scale value
            this.scale = Number(active.dataset.value);
        }

        return new Promise(res => this._promiseResolve = res);
    }

    private _close(result: ExportModalResult | null): void {
        this.modal.style.display = "none";
        if (this._promiseResolve) { this._promiseResolve(result); this._promiseResolve = null; }
    }
}

export class ConfirmModal extends ModalBase<boolean> {
    constructor(opts: ModalBaseOptions = {}) {
        super(opts);
        this.modal = document.getElementById("modal")!;
        this.controlContainer = this.modal.querySelector(".modal-control")!;
    }

    protected renderControl(): void {
        this.controlContainer.innerHTML = "";
    }

    protected getResult(): boolean {
        return true;
    }

    override show(): Promise<boolean> {
        return super.show().then(result => result === true);
    }
}
