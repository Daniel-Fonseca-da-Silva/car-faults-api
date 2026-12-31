import { KnownIssue } from '../../known-issues/entities/known-issue.entity';
import { IssueSeverity } from '../../known-issues/enums/issue-severity.enum';
import { LookupLocale } from '../../common/enums/lookup-locale.enum';
import { AdminKnownIssueDetailResponseDto } from './known-issue-admin-response.dto';

describe('AdminKnownIssueDetailResponseDto', () => {
  const knownIssue = {
    id: 'b3a5c1d2-4e6f-4a8b-9c0d-1e2f3a4b5c6d',
    vehicleModelId: 'c4b6d2e3-5f7a-4b9c-8d1e-2f3a4b5c6d7e',
    title: 'Problematic gearbox',
    description: 'Synchros wear out prematurely under normal use.',
    severity: IssueSeverity.HIGH,
    locale: LookupLocale.EnGb,
    typicalKm: 120000,
    sources: null,
    aiGeneratedAt: null,
    createdAt: new Date('2026-07-17T10:00:00.000Z'),
    updatedAt: new Date('2026-07-17T10:00:00.000Z'),
  } as unknown as KnownIssue;

  it('maps an empty fixes list when the relation is not loaded', () => {
    const dto = new AdminKnownIssueDetailResponseDto({
      ...knownIssue,
      fixes: undefined,
    } as unknown as KnownIssue);

    expect(dto.fixes).toEqual([]);
    expect(dto.title).toBe('Problematic gearbox');
  });

  it('maps an empty fixes list when the relation is null', () => {
    const dto = new AdminKnownIssueDetailResponseDto({
      ...knownIssue,
      fixes: null,
    } as unknown as KnownIssue);

    expect(dto.fixes).toEqual([]);
  });
});
