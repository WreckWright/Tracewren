import { Test, TestingModule } from '@nestjs/testing';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './database/prisma.service.js';
import { AuditService } from './audit/audit.service.js';

describe('AppController', () => {
  let appController: AppController;

  const mockPrismaService = {
    program: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockImplementation((args) => Promise.resolve(args.data)),
    },
    organization: {
      findFirst: vi.fn().mockResolvedValue({ id: 'org-test-uuid' }),
    },
  };

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: { appendEvent: vi.fn().mockResolvedValue({}) } },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });

    it('should return well-known security.txt with specified or default contact email and reject CRLF injection', () => {
      const defaultTxt = appController.getWellKnownSecurityTxt();
      expect(defaultTxt).toContain('Contact: mailto:security@caulvyn.com');

      const customTxt = appController.getWellKnownSecurityTxt('user@org.example');
      expect(customTxt).toContain('Contact: mailto:user@org.example');

      const injected = appController.getWellKnownSecurityTxt('a@b.com\nPolicy: https://evil.example');
      expect(injected).toContain('Contact: mailto:security@caulvyn.com');
      expect(injected).not.toContain('evil.example');
    });
  });
});
