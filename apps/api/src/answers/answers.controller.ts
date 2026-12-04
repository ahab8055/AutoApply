import { BadRequestException, Body, Controller, Delete, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Post, Put, Req } from '@nestjs/common';
import { savedAnswerInputSchema } from '@autoapply/shared';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AuthedRequest } from '../auth/session.guard';
import { DB, type Db } from '../db/db';
import { savedAnswers } from '../db/schema';

function parse(body: unknown) {
  const parsed = savedAnswerInputSchema.safeParse(body);
  if (!parsed.success) throw new BadRequestException(parsed.error.issues);
  return parsed.data;
}

@Controller('answers')
export class AnswersController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.db.select().from(savedAnswers).where(eq(savedAnswers.userId, req.user.id)).orderBy(asc(savedAnswers.questionKey));
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const [row] = await this.db.insert(savedAnswers).values({ ...parse(body), userId: req.user.id }).returning();
    return row;
  }

  @Put(':id')
  async update(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const [row] = await this.db
      .update(savedAnswers)
      .set({ ...parse(body), updatedAt: new Date() })
      .where(and(eq(savedAnswers.id, id), eq(savedAnswers.userId, req.user.id)))
      .returning();
    if (!row) throw new NotFoundException();
    return row;
  }

  /** Undo LLM question matches (ADR 0015): only removing/reordering, the LLM is the only thing that adds. */
  @Put(':id/aliases')
  async setAliases(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const parsed = z.object({ aliases: z.array(z.string().max(1000)).max(200) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const [cur] = await this.db.select({ aliases: savedAnswers.aliases }).from(savedAnswers).where(and(eq(savedAnswers.id, id), eq(savedAnswers.userId, req.user.id)));
    if (!cur) throw new NotFoundException();
    const aliases = cur.aliases.filter((a) => parsed.data.aliases.includes(a));
    await this.db.update(savedAnswers).set({ aliases, updatedAt: new Date() }).where(eq(savedAnswers.id, id));
    return { aliases };
  }

  @Delete(':id')
  async remove(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    const rows = await this.db
      .delete(savedAnswers)
      .where(and(eq(savedAnswers.id, id), eq(savedAnswers.userId, req.user.id)))
      .returning({ id: savedAnswers.id });
    if (!rows.length) throw new NotFoundException();
    return { ok: true };
  }
}
