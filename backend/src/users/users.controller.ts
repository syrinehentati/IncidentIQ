import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from './entities/user.entity';
import { CreateUserDto, GroupDto, UpdateUserDto } from './dto/user.dto';
import { toPublicUser, UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** Names and groups only, so agents can pick an assignee. */
  @Get('directory')
  async directory() {
    return (await this.users.findAll()).map((u) => ({
      id: u.id,
      name: u.name,
      group_ids: u.groups.map((g) => g.id),
    }));
  }

  @Get()
  @Roles('admin')
  async findAll() {
    return (await this.users.findAll()).map(toPublicUser);
  }

  @Post()
  @Roles('admin')
  async create(@Body() dto: CreateUserDto) {
    return toPublicUser(await this.users.create(dto));
  }

  @Patch(':id')
  @Roles('admin')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return toPublicUser(await this.users.update(id, dto, actor));
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser) {
    return this.users.remove(id, actor);
  }
}

@Controller('groups')
export class GroupsController {
  constructor(private readonly users: UsersService) {}

  @Get()
  findAll() {
    return this.users.findAllGroups();
  }

  @Post()
  @Roles('admin')
  create(@Body() dto: GroupDto) {
    return this.users.createGroup(dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GroupDto) {
    return this.users.updateGroup(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.removeGroup(id);
  }
}
