import { Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MaxLength } from 'class-validator';
import type { CookieOptions, Response } from 'express';
import type { AuthUser } from '../users/entities/user.entity';
import { UserEntity } from '../users/entities/user.entity';
import { toPublicUser, UsersService } from '../users/users.service';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from './auth.constants';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './decorators';

class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MaxLength(128)
  password!: string;
}

/**
 * Same-site deployments (or a proxy) can keep the default `lax`. When the
 * frontend and API are on different sites, set COOKIE_SAMESITE=none (HTTPS only).
 */
export function cookieOptions(): CookieOptions {
  const sameSite = (process.env.COOKIE_SAMESITE as CookieOptions['sameSite']) || 'lax';
  return {
    httpOnly: true,
    sameSite,
    secure: sameSite === 'none' || process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_SECONDS * 1000,
    path: '/',
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.startSession(await this.auth.login(dto.email, dto.password), res);
  }

  @Public()
  @Get('demo')
  demoPersonas() {
    return this.auth.demoPersonas();
  }

  @Public()
  @Post('demo/:persona')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async demoLogin(
    @Param('persona') persona: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.startSession(await this.auth.demoLogin(persona), res);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    const { maxAge: _maxAge, ...opts } = cookieOptions();
    res.clearCookie(SESSION_COOKIE, opts);
    return { ok: true };
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return toPublicUser((await this.users.findById(user.id))!);
  }

  private async startSession(user: UserEntity, res: Response) {
    res.cookie(SESSION_COOKIE, await this.auth.signSession(user), cookieOptions());
    return toPublicUser(user);
  }
}
