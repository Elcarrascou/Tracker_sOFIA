// Reglas de usuario y clave. Las usan el portal y las funciones Edge, así que no importa nada.

export const CLAVE_MINIMA = 6;
export const CLAVE_MAXIMA = 72;

/** Dominio reservado que nunca recibe correo: el servicio de acceso exige uno por cuenta. */
const DOMINIO = 'usuarios.tracker-sofia.invalid';

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** "Sofía", "SOFIA" y " sofia " son el mismo usuario. */
export const normalizarUsuario = (texto: string) => sinTildes(texto.trim());

/** Entre 2 y 30: letras, números y un punto, guion o guion bajo entre medio. */
export const usuarioValido = (usuario: string) =>
  usuario.length >= 2 && usuario.length <= 30 && /^[a-z0-9]+([._-][a-z0-9]+)*$/.test(usuario);

export const correoDe = (usuario: string) => `${usuario}@${DOMINIO}`;

export const PROBLEMA_USUARIO = 'Usa entre 2 y 30 letras o números, sin espacios. También sirven punto y guion.';
export const PROBLEMA_CLAVE = `La clave debe tener entre ${CLAVE_MINIMA} y ${CLAVE_MAXIMA} caracteres.`;

export const claveValida = (clave: string) => clave.length >= CLAVE_MINIMA && clave.length <= CLAVE_MAXIMA;
