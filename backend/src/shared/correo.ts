import nodemailer from 'nodemailer';

export interface Mensaje {
  para: string;
  asunto: string;
  texto: string;
}

export type EnviarCorreo = (mensaje: Mensaje) => Promise<void>;

export function crearCorreo(smtpUrl: string, remitente: string): EnviarCorreo {
  const transporte = nodemailer.createTransport(smtpUrl);
  return async ({ para, asunto, texto }) => {
    await transporte.sendMail({ from: remitente, to: para, subject: asunto, text: texto });
  };
}
