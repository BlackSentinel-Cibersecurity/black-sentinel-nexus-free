import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User, UserRole } from '../../database/entities/user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private userRepo: Repository<User>) {}

  private checkPassword(password: unknown) {
    if (typeof password !== 'string' || password.length < 12) {
      throw new BadRequestException('Password must be at least 12 characters');
    }
  }

  async findAll(): Promise<any[]> {
    const users = await this.userRepo.find({ order: { createdAt: 'DESC' } });
    return users.map(({ password, ...u }) => u);
  }

  async findOne(id: string): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const { password, ...result } = user;
    return result;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { email } });
  }

  async create(data: {
    email: string;
    name: string;
    password: string;
    role?: UserRole;
  }): Promise<any> {
    this.checkPassword(data.password);
    // FREE VERSION: Max 3 users
    const MAX_USERS_FREE = 3;
    const totalUsers = await this.userRepo.count();
    if (totalUsers >= MAX_USERS_FREE) {
      throw new BadRequestException(
        `Free version limited to ${MAX_USERS_FREE} users. Upgrade to Enterprise for unlimited users.`,
      );
    }

    const exists = await this.userRepo.findOne({
      where: { email: data.email },
    });
    if (exists) throw new ConflictException('Email already registered');

    const hash = await bcrypt.hash(data.password, 10);
    const user = await this.userRepo.save(
      this.userRepo.create({
        email: data.email,
        name: data.name,
        password: hash,
        role: data.role || 'analyst',
      }),
    );

    const { password, ...result } = user;
    return result;
  }

  async update(
    id: string,
    data: {
      name?: string;
      email?: string;
      role?: UserRole;
      isActive?: boolean;
    },
  ): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    if (data.email && data.email !== user.email) {
      const exists = await this.userRepo.findOne({
        where: { email: data.email },
      });
      if (exists) throw new ConflictException('Email already in use');
    }

    if (
      user.role === 'admin' &&
      (data.isActive === false || (data.role && data.role !== 'admin'))
    ) {
      const admins = await this.userRepo.count({
        where: { role: 'admin', isActive: true },
      });
      if (admins <= 1)
        throw new BadRequestException(
          'The last admin cannot be disabled or demoted',
        );
    }

    // Only these fields: the body is not checked by the validation pipe.
    for (const key of ['name', 'email', 'role', 'isActive'] as const) {
      if (data[key] !== undefined) Object.assign(user, { [key]: data[key] });
    }
    const saved = await this.userRepo.save(user);
    const { password, ...result } = saved;
    return result;
  }

  async changePassword(
    id: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepo.findOne({
      where: { id },
      select: ['id', 'password'],
    });
    if (!user) throw new NotFoundException('User not found');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    this.checkPassword(newPassword);

    user.password = await bcrypt.hash(newPassword, 10);
    await this.userRepo.save(user);
  }

  async resetPassword(id: string, newPassword: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    this.checkPassword(newPassword);

    user.password = await bcrypt.hash(newPassword, 10);
    await this.userRepo.save(user);
  }

  async remove(id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.role === 'admin')
      throw new BadRequestException('Cannot delete admin user');
    await this.userRepo.remove(user);
  }

  async getStats() {
    const users = await this.userRepo.find();
    const total = users.length;
    const active = users.filter((u) => u.isActive).length;
    const byRole: Record<string, number> = {};
    for (const u of users) {
      byRole[u.role] = (byRole[u.role] || 0) + 1;
    }
    return { total, active, inactive: total - active, byRole };
  }
}
