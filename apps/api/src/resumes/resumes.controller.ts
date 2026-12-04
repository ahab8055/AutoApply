import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Post, Req, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { AuthedRequest } from '../auth/session.guard';
import { ResumesService } from './resumes.service';

// under Next's 10MB proxy body limit
const MAX_BYTES = 5 * 1024 * 1024;

@Controller('resumes')
export class ResumesController {
  constructor(private readonly resumes: ResumesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  upload(@Req() req: AuthedRequest, @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined) {
    if (!file) throw new BadRequestException('Attach a file in field "file" (max 5 MB)');
    return this.resumes.upload(req.user.id, file);
  }

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.resumes.list(req.user.id);
  }

  @Get(':id')
  get(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.resumes.get(req.user.id, id);
  }

  @Get(':id/file')
  async file(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const f = await this.resumes.file(req.user.id, id);
    res.attachment(f.filename);
    res.type(f.mimeType);
    return new StreamableFile(f.buffer);
  }

  @Post(':id/extract')
  async retry(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    await this.resumes.retry(req.user.id, id);
    return { ok: true };
  }

  @Post(':id/apply')
  apply(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.resumes.apply(req.user.id, id);
  }
}
