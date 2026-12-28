import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ServerStatus } from './server-status';

@Component({
  selector: 'app-status-page',
  imports: [DatePipe],
  templateUrl: './status-page.html',
})
export class StatusPage {
  protected readonly server = inject(ServerStatus);
}
