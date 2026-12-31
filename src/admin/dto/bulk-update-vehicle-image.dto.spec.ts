import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdminBulkUpdateVehicleImageDto } from './bulk-update-vehicle-image.dto';

const UUID_A = 'b3a5c1d2-4e6f-4a8b-9c0d-1e2f3a4b5c6d';
const UUID_B = 'c3a5c1d2-4e6f-4a8b-9c0d-1e2f3a4b5c6d';
const IMAGE = 'https://cdn.example.com/vehicle-images/polo.jpg';

describe('AdminBulkUpdateVehicleImageDto', () => {
  const originalR2PublicBaseUrl = process.env.R2_PUBLIC_BASE_URL;

  beforeEach(() => {
    process.env.R2_PUBLIC_BASE_URL = 'https://cdn.example.com';
  });

  afterEach(() => {
    process.env.R2_PUBLIC_BASE_URL = originalR2PublicBaseUrl;
  });

  const build = (body: Record<string, unknown>) =>
    plainToInstance(AdminBulkUpdateVehicleImageDto, body);

  it('accepts uuid ids and an image URL', async () => {
    const errors = await validate(
      build({ ids: [UUID_A, UUID_B], imageUrl: IMAGE }),
    );
    expect(errors).toHaveLength(0);
  });

  it('rejects an empty id list', async () => {
    const errors = await validate(build({ ids: [], imageUrl: IMAGE }));
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects more than 500 ids', async () => {
    const ids = Array.from({ length: 501 }, () => UUID_A);
    const errors = await validate(build({ ids, imageUrl: IMAGE }));
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects non-uuid ids', async () => {
    const errors = await validate(
      build({ ids: ['not-a-uuid'], imageUrl: IMAGE }),
    );
    expect(errors.length).toBeGreaterThan(0);
  });
});
