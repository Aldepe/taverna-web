import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { appConfig } from '../../app.config';
import { StatusPage } from './status-page';

describe('StatusPage', () => {
  let page: ComponentFixture<StatusPage>;
  let server: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClient(), provideHttpClientTesting()],
    });
    page = TestBed.createComponent(StatusPage);
    server = TestBed.inject(HttpTestingController);
    page.detectChanges();
  });

  afterEach(() => server.verify());

  const text = () => (page.nativeElement as HTMLElement).textContent;

  // The exact address matters: //api/v1/status would ask another host.
  const request = () => server.expectOne('/api/v1/status');

  it('shows the version and the number of starts', async () => {
    expect(text()).toContain('Checking…');

    request().flush({
      version: '0.1.0',
      starts: 7,
      firstStartedAt: '2026-12-28T18:00:00Z',
      startedAt: '2026-12-29T18:00:00Z',
    });
    await page.whenStable();

    expect(text()).toContain('Everything is working.');
    expect(text()).toContain('0.1.0');
    expect(text()).toContain('7');
  });

  it('gives the reason when the server is not ready', async () => {
    request().flush(
      { detail: 'The database is not responding.' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await page.whenStable();

    expect(text()).toContain('The database is not responding.');
  });

  it('checks again when nobody answered', async () => {
    request().error(new ProgressEvent('error'));
    await page.whenStable();
    expect(text()).toContain('The server does not answer.');

    (page.nativeElement as HTMLElement).querySelector('button')!.click();
    TestBed.tick();

    request().flush({ version: '0.1.0', starts: 8, firstStartedAt: '', startedAt: '' });
    await page.whenStable();
    expect(text()).toContain('Everything is working.');
  });
});
