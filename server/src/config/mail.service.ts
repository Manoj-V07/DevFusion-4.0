import nodemailer from 'nodemailer';
import { logger } from './logger';

class MailService {
  async sendEmail(to: string, subject: string, html: string, text: string) {
    try {
      const hasSmtp = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;

      if (hasSmtp) {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });

        await transporter.sendMail({
          from: process.env.SMTP_FROM || '"DevFusion Team" <noreply@devfusion.com>',
          to,
          subject,
          text,
          html,
        });

        logger.info(`✉️ Email successfully sent via SMTP to ${to}: ${subject}`);
      } else {
        logger.info(`✉️ [Local Mail Log] Outgoing Email:
---------------------------------------------
To: ${to}
Subject: ${subject}
Text Content:
${text}
---------------------------------------------`);
      }
    } catch (error: any) {
      logger.error(`❌ Failed to send email to ${to} via SMTP: ${error.message}`);
      logger.info(`✉️ [Fallback Mail Log] To: ${to} | Subject: ${subject}\nContent:\n${text}`);
    }
  }

  async sendVerificationEmail(to: string, name: string, token: string) {
    const url = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email?token=${token}`;
    const subject = 'Verify your email address - DevFusion';
    const text = `Hi ${name},\n\nPlease verify your email by clicking the link: ${url}\n\nThis link will expire in 24 hours.`;
    const html = `<p>Hi <b>${name}</b>,</p><p>Please verify your email address for DevFusion by clicking the link below:</p><p><a href="${url}" target="_blank">${url}</a></p><p>This link will expire in 24 hours.</p>`;
    await this.sendEmail(to, subject, html, text);
  }

  async sendPasswordResetOtp(to: string, name: string, otp: string) {
    const subject = 'Reset your password - DevFusion';
    const text = `Hi ${name},\n\nYour OTP for resetting password is: ${otp}\n\nThis OTP will expire in 15 minutes.`;
    const html = `<p>Hi <b>${name}</b>,</p><p>You requested to reset your password. Use the following 6-digit OTP code to proceed:</p><h2>${otp}</h2><p>This OTP will expire in 15 minutes.</p>`;
    await this.sendEmail(to, subject, html, text);
  }
}

export const mailService = new MailService();
export default mailService;
