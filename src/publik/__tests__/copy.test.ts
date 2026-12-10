import {translate} from '../../antichat/locales';
import {applyPublikCopy, PUBLIK_COPY} from '../copy';

describe('publik copy', () => {
  it('replaces only the lines that are not true in the publik edition', () => {
    applyPublikCopy();
    expect(translate('firstRun.footnote', {size: '1.1 GB'})).toBe(
      PUBLIK_COPY.footnote.replace('{{size}}', '1.1 GB'),
    );
    expect(translate('firstRun.footnote', {size: '1 GB'})).not.toMatch(
      /No account/,
    );
    expect(translate('settings.privacy_.never1')).toBe(PUBLIK_COPY.never1);
    expect(translate('settings.privacy_.stays1')).toBe(PUBLIK_COPY.stays1);
    expect(translate('settings.privacy_.never2')).toBe(
      'No ads and no tracking',
    );
  });
});
