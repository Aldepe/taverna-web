import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from './app.config';

describe('the routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClient(), provideHttpClientTesting()],
    });
  });

  for (const address of ['/', '/something/that/does/not/exist']) {
    it(`open the status of the server from ${address}`, async () => {
      const harness = await RouterTestingHarness.create(address);
      TestBed.inject(HttpTestingController).expectOne('/api/v1/status');

      expect(TestBed.inject(Router).url).toBe('/');
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Server status');
    });
  }
});
