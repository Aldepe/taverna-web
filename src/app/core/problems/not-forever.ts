import { HttpInterceptorFn } from '@angular/common/http';

/** Reading takes much less, unless the network has gone without telling anybody. Then the answer never comes. */
const LONGEST_WAIT = 8_000;

/** Only for reading. Uploading a map can take its time. */
export const notForever: HttpInterceptorFn = (request, next) =>
  next(request.method === 'GET' ? request.clone({ timeout: LONGEST_WAIT }) : request);
