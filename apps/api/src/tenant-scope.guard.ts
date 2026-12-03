import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from './database/prisma.service.js';
import { IS_PUBLIC_KEY } from './auth/decorators/public.decorator.js';

@Injectable()
export class TenantScopeGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.id) throw new ForbiddenException('Authenticated user context is required.');

    const basePath = String(req.baseUrl || '').replace(/\/$/, '');
    const routePath = String(req.route?.path || '');
    const path = routePath.startsWith(basePath) ? routePath : `${basePath}${routePath}`;
    const normalizedPath = path.replace(/^\/api(?=\/)/, '');
    const method = String(req.method || 'GET').toUpperCase();
    const reportRoute = normalizedPath.includes('/reports/:id');
    const defenderRoute = normalizedPath.includes('/defenders/:id');
    const githubRoute = normalizedPath.includes('/organizations/:id/github');
    const dto = req.body || {};
    let organizationId = req.params?.id && githubRoute ? req.params.id :
      (req.query?.orgId || dto.organizationId || req.headers['x-organization-id']);
    let organizationSlug = req.query?.orgSlug || dto.orgSlug;

    if (reportRoute) {
      const id = req.params.id;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const report = await this.prisma.report.findFirst({
        where: isUuid ? { id } : { displayId: { equals: id, mode: 'insensitive' } },
        select: { organizationId: true },
      });
      if (!report) throw new ForbiddenException('Report is outside the active organization.');
      if (organizationId && organizationId !== report.organizationId) throw new ForbiddenException('Cross-tenant report access is forbidden.');
      organizationId = report.organizationId;
    } else if (defenderRoute) {
      const defender = await this.prisma.programDefender.findUnique({ where: { id: req.params.id }, select: { organizationId: true } });
      if (!defender) throw new ForbiddenException('Defender is outside the active organization.');
      if (organizationId && organizationId !== defender.organizationId) throw new ForbiddenException('Cross-tenant defender access is forbidden.');
      organizationId = defender.organizationId;
    }

    if (!organizationId && organizationSlug) {
      const organization = await this.prisma.organization.findUnique({ where: { slug: organizationSlug }, select: { id: true } });
      organizationId = organization?.id;
    }
    if (!organizationId) throw new ForbiddenException('An active organization context is required.');

    const membership = user.memberships?.find((m: any) => m.organizationId === organizationId && m.status === 'ACTIVE');
    if (!membership) throw new ForbiddenException('Active membership in this organization is required.');
    const adminOnly = (method === 'POST' && normalizedPath === '/v1/programs') ||
      (method === 'DELETE' && defenderRoute) ||
      (method === 'POST' && githubRoute) ||
      (normalizedPath === '/v1/invitations/send') || (normalizedPath === '/v1/invitations/outbox');
    if (adminOnly && !['ORG_OWNER', 'ORG_ADMIN'].includes(membership.role)) {
      throw new ForbiddenException('Organization owner or administrator role is required.');
    }
    req.organization = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    req.activeMembership = membership;
    return true;
  }
}
