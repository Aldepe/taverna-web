import { Component } from '@angular/core';

/** The gold leaf that the drawings share. It is once in the page and they use it as url(#gold). */
@Component({
  selector: 'app-gold',
  template: `
    <svg width="0" height="0" aria-hidden="true">
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f9e39a" />
        <stop offset=".45" stop-color="#dba634" />
        <stop offset=".6" stop-color="#f4d377" />
        <stop offset="1" stop-color="#b57d1c" />
      </linearGradient>
    </svg>
  `,
  styles: `
    svg {
      position: absolute;
    }
  `,
})
export class Gold {}
