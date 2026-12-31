import {
  HttpBackend,
  HttpEventType,
  HttpRequest,
  HttpXhrBackend,
  HttpXsrfTokenExtractor,
} from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { lastValueFrom, tap } from 'rxjs';
import { Api } from '../../core/api/api';
import { bringCampaign, saveCampaign, sendCampaignFile } from '../../core/api/functions';
import { ArrivedFileResponse, ReadyFileResponse } from '../../core/api/models';
import { ConnectionLost } from '../../core/problems/problems';

/** What sends the files. The usual way of asking for things cannot say how much of a file has already gone. */
export const COURIER = new InjectionToken<HttpBackend>('courier', {
  providedIn: 'root',
  factory: () => inject(HttpXhrBackend),
});

/** Campaigns that go away in a file, and the ones that come in one. */
@Injectable({ providedIn: 'root' })
export class MovingCampaigns {
  private readonly api = inject(Api);
  private readonly courier = inject(COURIER);
  private readonly token = inject(HttpXsrfTokenExtractor);

  /** It waits in the server until the browser takes it. */
  save(campaign: string): Promise<ReadyFileResponse> {
    return this.api.invoke(saveCampaign, { campaign });
  }

  /** The browser is who downloads it, as anything else. */
  take({ id, name }: ReadyFileResponse): void {
    const link = document.createElement('a');
    link.href = `/api/v1/campaign-files/${id}`;
    link.download = name;
    link.click();
  }

  /** @param told how much of it has gone, from 0 to 1 */
  async send(file: File, told: (part: number) => void): Promise<ArrivedFileResponse> {
    const request = new HttpRequest('POST', sendCampaignFile.PATH, file, { reportProgress: true });
    const headers = request.headers
      .set('content-type', 'application/octet-stream')
      .set('X-XSRF-TOKEN', this.token.getToken() ?? '');
    const answer = await lastValueFrom(
      this.courier.handle(request.clone({ headers })).pipe(
        tap((event) => {
          if (event.type === HttpEventType.UploadProgress) {
            told(event.loaded / (event.total ?? file.size));
          }
        }),
      ),
    );
    if (answer.type !== HttpEventType.Response) {
      throw new ConnectionLost();
    }
    return answer.body as ArrivedFileResponse;
  }

  /** Gives back the identifier of the new one. */
  async bring({ id }: ArrivedFileResponse): Promise<string> {
    return (await this.api.invoke(bringCampaign, { file: id })).id;
  }
}
