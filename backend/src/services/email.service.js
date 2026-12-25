import nodemailer from "nodemailer";
import { env, isConfiguredValue } from "../config/env.js";

let transporter;

const getTransporter = () => {
  if (
    !isConfiguredValue(env.smtpHost) ||
    !isConfiguredValue(env.smtpUser) ||
    !isConfiguredValue(env.smtpPassword) ||
    !isConfiguredValue(env.smtpFrom)
  ) {
    throw new Error("SMTP settings are incomplete.");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPassword
      }
    });
  }
  return transporter;
};

export const sendEmail = async ({ to, subject, html, text }) =>
  getTransporter().sendMail({
    from: env.smtpFrom,
    to,
    subject,
    html,
    text
  });
