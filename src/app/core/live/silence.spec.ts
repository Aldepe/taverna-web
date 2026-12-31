import { HttpErrorResponse } from '@angular/common/http';
import { whoIsSilent } from './silence';

const nobody = new HttpErrorResponse({ status: 0 });
const theTunnel = new HttpErrorResponse({ status: 502 });

describe('when nobody answers', () => {
  it('is Taverna in the PC where it runs, also without Internet', () => {
    expect(whoIsSilent(nobody, true, 'localhost')).toBe('taverna');
    expect(whoIsSilent(nobody, false, 'localhost')).toBe('taverna');
  });

  it('is Taverna when the tunnel says so', () => {
    expect(whoIsSilent(theTunnel, true, 'taverna.example')).toBe('taverna');
  });

  it('is the connection when the device has none', () => {
    expect(whoIsSilent(nobody, false, 'taverna.example')).toBe('connection');
  });

  it('can be anybody when there is only silence', () => {
    expect(whoIsSilent(nobody, true, 'taverna.example')).toBe('unknown');
    expect(whoIsSilent(new Error('no idea'), true, 'taverna.example')).toBe('unknown');
  });
});
