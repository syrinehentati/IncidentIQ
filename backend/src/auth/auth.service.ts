import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UserEntity } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { DEMO_PERSONAS, demoEmail, isDemoMode } from './demo';

// Compared against when the email is unknown, so a failed login takes the
// same time whether or not the account exists (no user enumeration).
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<UserEntity> {
    const user = await this.users.findByEmailWithPassword(email);
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid email or password');
    return (await this.users.findById(user.id))!;
  }

  async demoLogin(persona: string): Promise<UserEntity> {
    if (!isDemoMode() || !DEMO_PERSONAS.some((p) => p.key === persona)) {
      throw new NotFoundException();
    }
    const found = await this.users.findByEmailWithPassword(demoEmail(persona));
    if (!found) throw new NotFoundException('Demo account not set up');
    return (await this.users.findById(found.id))!;
  }

  demoPersonas() {
    return isDemoMode()
      ? DEMO_PERSONAS.map(({ key, name, role, groups, blurb }) => ({
          key,
          name,
          role,
          groups,
          blurb,
        }))
      : [];
  }

  signSession(user: UserEntity): Promise<string> {
    return this.jwt.signAsync({ sub: user.id });
  }
}
