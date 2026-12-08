import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { EmailService, SMTPConfig } from '../email/email.service';
import { LoginDto, AuthResponseDto, JwtPayloadDto, ResetPasswordDto } from './dto/auth.dto';
import { USER_ROLES } from './decorators/auth.decorators';

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

@Injectable()
export class AuthService {
  constructor(
    private databaseService: DatabaseService,
    private jwtService: JwtService,
    private emailService: EmailService,
  ) {}

  async login(loginDto: LoginDto): Promise<{ user: AuthResponseDto; token: string }> {

    const { mail, pwd } = loginDto;

    // Find user by email
    const user = await this.databaseService.users.findFirst({
      where: { email: mail },
    });

    if (!user) {
      throw new UnauthorizedException(
        "User doesn't exist."
      );
    }


    // Check if user is banned (treat as unverified)
    if (user.banned) {
      throw new UnauthorizedException({
        message: 'This user is banned. Please, contact us at its.junta@gmail.com',
        code: 'USER_BANNED',
        error: 'This user is banned. Please, contact us at its.junta@gmail.com'
      });
    }

    if (!user.password) {
      throw new UnauthorizedException('The password is incorrect');
    }

    // Verify password
    const isPasswordValid = await compare(pwd, user.password);
    if (!isPasswordValid) {
      console.log("isPasswordValid")
      throw new UnauthorizedException('The password is incorrect');
    }

    return this.generateAuthResponse(user);
  }

  async impersonate(email: string, impersonatorUser: any): Promise<{ user: AuthResponseDto; token: string }> {
    // Check if impersonator is superadmin
    if (impersonatorUser.role !== USER_ROLES.SUPERADMIN) {
      throw new UnauthorizedException('Only superadmins can impersonate other users');
    }

    // Find user to impersonate by email
    const user = await this.databaseService.users.findFirst({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException("User doesn't exist.");
    }

    // Check if user is banned
    if (user.banned) {
      throw new UnauthorizedException("Cannot impersonate user: user is banned.");
    }

    return this.generateAuthResponse(user);
  }

  private async generateAuthResponse(user: any): Promise<{ user: AuthResponseDto; token: string }> {
    // Create JWT payload
    const payload: JwtPayloadDto = {
      mail: user.email!,
      name: user.first_name!,
      role: user.role_id || 3, // Default to player role if not set
      id: user.id.toString(),
    };

    // Generate JWT token
    const token = this.jwtService.sign(payload, {
      expiresIn: '60d',
    });

    // Prepare response
    const authResponse: AuthResponseDto = {
      name: user.first_name!,
      email: user.email!,
      id: user.id.toString(),
      role: user.role_id || 3,
    };

    return { user: authResponse, token };
  }

  async validateUser(payload: JwtPayloadDto): Promise<JwtPayloadDto | null> {
    // Additional validation can be added here if needed
    // For now, we trust the JWT payload if it's valid
    return payload;
  }

  async resetPasswordRequest(mail: string): Promise<{ success: boolean; message: string }> {
    const user = await this.databaseService.users.findFirst({
      select: { id: true, first_name: true, email: true },
      where: { email: mail },
    });

    if (!user) {
      // Don't reveal if user exists or not for security
      return { success: true, message: 'If an account with this email exists, a password reset email has been sent.' };
    }

    // Generate token for password reset
    const resetToken = this.generateHash(mail);
    const resetUrl = `${process.env.NEXT_PUBLIC_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;

    // Get SMTP configuration from environment variables
    const smtpConfig: SMTPConfig = {
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER_JUNTA || '',
      password: process.env.SMTP_PWD_JUNTA || '',
    };

    try {
      const emailSent = await this.emailService.sendPasswordResetEmail(
        mail,
        user.first_name || 'User',
        resetUrl,
        smtpConfig
      );

      if (emailSent) {
        return {
          success: true,
          message: 'Password reset email sent! Please check your inbox.'
        };
      } else {
        return {
          success: false,
          message: 'Failed to send password reset email. Please try again later.'
        };
      }
    } catch (error) {
      console.error('Password reset email error:', error);
      return {
        success: false,
        message: 'Failed to send password reset email. Please try again later.'
      };
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    try {
      console.log(`token`, token);
      const decrypted = this.decryptHash(token);
      const values = decrypted.split('#');

      if (values.length !== 2) {
        return { success: false, message: 'Invalid reset token format' };
      }

      const mail = values[0];
      const timestamp = parseInt(values[1]);

      // Check if token is expired (24 hours)
      const tokenAge = Date.now() - timestamp;
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

      if (tokenAge > maxAge) {
        return {
          success: false,
          message: 'Password reset link has expired. Please request a new one.'
        };
      }

      // Find user by email
      const user = await this.databaseService.users.findFirst({
        where: { email: mail },
        select: { id: true, email: true }
      });

      if (!user) {
        return {
          success: false,
          message: 'User not found. The reset link may be invalid.'
        };
      }

      // Hash and update password
      const hashedPassword = await hash(newPassword, 12);

      await this.databaseService.users.update({
        where: { email: mail },
        data: { password: hashedPassword },
      });

      console.log(`✅ Password reset successfully for user: ${mail}`);

      return { success: true, message: 'Your password has been successfully reset! You can now log in.' };
    } catch (error) {
      console.error('Reset password error:', error);
      return { success: false, message: 'Invalid or expired reset link. Please request a new one.' };
    }
  }

  private getEncryptionKey(): Buffer {
    const secret = process.env.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET
    // Ensure the key is exactly 32 bytes for AES-256
    return crypto.createHash('sha256').update(secret).digest();
  }

  private generateHash(mail: string): string {
    const timestamp = Date.now();
    const data = `${mail}#${timestamp}`;

    const key = this.getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    // Combine IV + authTag + encrypted data and encode as base64url (URL-safe)
    const combined = Buffer.concat([iv, authTag, Buffer.from(encrypted, 'hex')]);
    return combined.toString('base64url');
  }

  private decryptHash(token: string): string {
    try {
      const key = this.getEncryptionKey();
      const combined = Buffer.from(token, 'base64url');

      // Extract IV, authTag, and encrypted data
      const iv = combined.subarray(0, IV_LENGTH);
      const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
      const encrypted = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

      const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted.toString('hex'), 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      throw new BadRequestException('Invalid token');
    }
  }
}
