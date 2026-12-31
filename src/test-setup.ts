import '@testing-library/jest-dom/vitest';

// jsdom 31 has no showModal/close on <dialog>: open state is the `open` attribute.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};

// jsdom 31 has no AnimationEvent: React then listens for the webkit-prefixed event name, and
// fireEvent.animationEnd never reaches onAnimationEnd. A minimal one makes the exit animation testable.
globalThis.AnimationEvent ??= class AnimationEvent extends Event {
  readonly animationName: string;
  readonly elapsedTime: number;
  readonly pseudoElement: string;
  constructor(type: string, init: AnimationEventInit = {}) {
    super(type, init);
    this.animationName = init.animationName ?? '';
    this.elapsedTime = init.elapsedTime ?? 0;
    this.pseudoElement = init.pseudoElement ?? '';
  }
} as typeof AnimationEvent;
