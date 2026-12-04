import { BadRequestException, Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { sectionUpdateSchema } from '@autoapply/shared';
import type { AuthedRequest } from '../auth/session.guard';
import { ProfileService } from './profile.service';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  get(@Req() req: AuthedRequest) {
    return this.profile.get(req.user.id);
  }

  @Put(':section')
  async update(@Req() req: AuthedRequest, @Param('section') section: string, @Body() body: unknown) {
    const parsed = sectionUpdateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Expected { data, verified }');
    await this.profile.update(req.user.id, section, parsed.data.data, parsed.data.verified);
    return { ok: true };
  }
}
