import { isWebLink } from './link-target';

describe('isWebLink', () => {
  it('treats http:// and https:// links as web links', () => {
    expect(isWebLink('https://company.sharepoint.com/doc')).toBe(true);
    expect(isWebLink('http://example.com')).toBe(true);
  });

  it('treats a bare macOS/Unix path as a local path', () => {
    expect(isWebLink('~/Documents/Vendor/test_plan_v3.xlsx')).toBe(false);
    expect(isWebLink('/Users/nithin/file.pdf')).toBe(false);
  });

  it('treats a Windows-style path as a local path', () => {
    expect(isWebLink('C:\\Users\\nithin\\file.pdf')).toBe(false);
  });

  it('is case-insensitive on the scheme', () => {
    expect(isWebLink('HTTPS://example.com')).toBe(true);
  });

  it('ignores leading/trailing whitespace', () => {
    expect(isWebLink('  https://example.com  ')).toBe(true);
  });
});
