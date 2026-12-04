import { BadRequestException, Body, Controller, Get, Inject, Post, Req } from '@nestjs/common';
import { notificationsReadSchema, type AppNotification } from '@autoapply/shared';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { AuthedRequest } from '../auth/session.guard';
import { DB, type Db } from '../db/db';
import { notifications } from '../db/schema';

@Controller('notifications')
export class NotificationsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async list(@Req() req: AuthedRequest): Promise<AppNotification[]> {
    const rows = await this.db.select().from(notifications).where(eq(notifications.userId, req.user.id)).orderBy(desc(notifications.createdAt)).limit(100);
    return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, link: n.link, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }));
  }

  /** Mark `ids` read, or every unread one when `ids` is omitted. */
  @Post('read')
  async read(@Req() req: AuthedRequest, @Body() body: unknown) {
    const parsed = notificationsReadSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const { ids } = parsed.data;
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, req.user.id), isNull(notifications.readAt), ids ? inArray(notifications.id, ids) : undefined));
    return { ok: true };
  }
}
