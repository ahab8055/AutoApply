import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccountController } from '../account/account.controller';
import { AccountService } from '../account/account.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';

@Module({
  controllers: [AuthController, AccountController],
  providers: [AuthService, AccountService, { provide: APP_GUARD, useClass: SessionGuard }],
})
export class AuthModule {}
