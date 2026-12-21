import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CvssController } from './cvss.controller.js';
import { CvssService } from './cvss.service.js';
import { calculateCvss31, estimateBountyReward, parseCvssVector } from './cvss.engine.js';
import { CalculateCvssDto } from './dto/calculate-cvss.dto.js';

describe('CVSS engine, service, controller & DTO full line coverage', () => {
  it('covers remaining cvss.engine.ts branches (empty metrics, missing colon, NONE/MEDIUM bounty, object input)', () => {
    expect(() => parseCvssVector('CVSS:3.1/')).toThrow('Vector contains no metric components');
    expect(() => parseCvssVector('CVSS:3.1/AVN/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toThrow(
      "Malformed metric segment (missing ':'): 'AVN'",
    );
    expect(() => parseCvssVector('CVSS:3.1/AV:N:EXTRA/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toThrow(
      "Malformed metric segment (unexpected ':'): 'AV:N:EXTRA'",
    );
    expect(() => parseCvssVector('CVSS:3.1/constructor:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toThrow(
      "Unknown metric key: 'constructor'",
    );

    expect(estimateBountyReward(0.0, 'NONE')).toEqual({ min: 0, max: 0, currency: 'USD' });
    expect(estimateBountyReward(5.3, 'MEDIUM', { min: 200, max: 2000, currency: 'EUR' })).toEqual({
      min: 380,
      max: 830,
      currency: 'EUR',
    });

    const fromObj = calculateCvss31({
      AV: 'N',
      AC: 'L',
      PR: 'N',
      UI: 'N',
      S: 'U',
      C: 'L',
      I: 'N',
      A: 'N',
    });
    expect(fromObj.vector).toBe('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N');
    expect(fromObj.severity).toBe('MEDIUM');
  });

  it('covers CvssService calculate (with/without policy, partial policy, invalid vector) and estimateProgramBounty', async () => {
    const prisma = {
      program: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: 'p-1', name: 'Core' })
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db unseeded')),
      },
    } as any;
    const service = new CvssService(prisma);
    const validVec = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H';

    const resDefault = service.calculate({ vector: validVec });
    expect(resDefault.baseScore).toBe(9.8);

    const resPartialPolicy = service.calculate({ vector: validVec, policy: {} });
    expect(resPartialPolicy.suggestedBountyRange.currency).toBe('USD');

    const resCustomPolicy = service.calculate({
      vector: validVec,
      policy: { min: 500, max: 5000, currency: 'GBP' },
    });
    expect(resCustomPolicy.suggestedBountyRange.currency).toBe('GBP');

    expect(() => service.calculate({ vector: 'INVALID' })).toThrow(BadRequestException);

    const est1 = await service.estimateProgramBounty(validVec, 'p-1');
    expect(est1.baseScore).toBe(9.8);

    const est2 = await service.estimateProgramBounty(validVec, 'p-missing');
    expect(est2.baseScore).toBe(9.8);

    const est3 = await service.estimateProgramBounty(validVec, 'p-err');
    expect(est3.baseScore).toBe(9.8);

    const est4 = await service.estimateProgramBounty(validVec);
    expect(est4.baseScore).toBe(9.8);

    await expect(service.estimateProgramBounty('INVALID')).rejects.toThrow(BadRequestException);
  });

  it('covers CvssController calculate and estimateBounty routes', async () => {
    const cvssService = {
      calculate: vi.fn().mockReturnValue({ baseScore: 9.8 }),
      estimateProgramBounty: vi.fn().mockResolvedValue({ baseScore: 7.5 }),
    };
    const controller = new CvssController(cvssService as any);

    expect(controller.calculate({ vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' })).toEqual({
      baseScore: 9.8,
    });
    expect(await controller.estimateBounty({ vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', programId: 'p-1' })).toEqual({
      baseScore: 7.5,
    });
  });

  it('validates CalculateCvssDto including nested BountyPolicyOverrideDto', async () => {
    const valid = plainToInstance(CalculateCvssDto, {
      vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
      policy: { min: 100, max: 5000, currency: 'USD' },
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalid = plainToInstance(CalculateCvssDto, {
      vector: 'BAD',
      policy: { currency: 123 as any },
    });
    const errors = await validate(invalid);
    expect(errors.length).toBeGreaterThan(0);
  });
});
