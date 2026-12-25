export type GM2IssuedSample = {
  raw: string;
  issuedAt: number;
  expiresAt?: number;
};

export interface GM2OfficialIssuer {
  issueSample(): Promise<GM2IssuedSample>;
}

export type GM2GeneratorResult = {
  success: boolean;
  sample: GM2IssuedSample | null;
  error: string | null;
};

export class GM2Generator {
  constructor(
    private readonly issuer: GM2OfficialIssuer
  ) {}

  async generate(): Promise<GM2GeneratorResult> {
    try {
      const sample = await this.issuer.issueSample();

      if (!sample.raw.trim()) {
        throw new Error('Empty official sample');
      }

      if (!Number.isSafeInteger(sample.issuedAt)) {
        throw new Error('Invalid issuance timestamp');
      }

      return {
        success: true,
        sample,
        error: null
      };
    } catch {
      return {
        success: false,
        sample: null,
        error: 'Unable to retrieve an official GM2 sample'
      };
    }
  }
}