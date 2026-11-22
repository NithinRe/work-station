import { Directive, ElementRef, HostListener, afterNextRender, inject, input } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

// D68: shows the full text in a tooltip, but only when it is actually cut off with
// "…". Text that fits never gets a tooltip.
//
// How it works with MatTooltip: MatTooltip only attaches its hover listeners once
// it has had a non-empty message, so the full text is set once after the first
// render and then cleared (so screen readers don't hear the visible text twice as
// a description). On each mouseenter, which reaches this listener before
// MatTooltip's own, the message is set to the text if it overflows, or left empty,
// which MatTooltip treats as "nothing to show".
@Directive({
  selector: '[appTruncateTooltip]',
  hostDirectives: [MatTooltip],
})
export class TruncateTooltip {
  readonly appTruncateTooltip = input.required<string>();

  private readonly tooltip = inject(MatTooltip, { self: true });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    this.tooltip.showDelay = 500;
    this.tooltip.position = 'above';
    afterNextRender(() => {
      this.tooltip.message = this.appTruncateTooltip();
      this.tooltip.message = '';
    });
  }

  @HostListener('mouseenter')
  protected updateMessage(): void {
    const el = this.el.nativeElement;
    const isCutOff = el.scrollWidth > el.clientWidth + 1;
    this.tooltip.message = isCutOff ? this.appTruncateTooltip() : '';
  }
}
