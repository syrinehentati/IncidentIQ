import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GroupEntity } from './entities/group.entity';
import { UserEntity } from './entities/user.entity';
import { GroupsController, UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, GroupEntity])],
  controllers: [UsersController, GroupsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
