import { entender, type Indice } from './clasificador';

/** Lo que la persona corrigió a mano. `undefined` = seguir lo que se entendió del texto. */
export interface Ajuste {
  proyecto_id?: string | null;
  responsable_id?: string | null;
  contraparte_id?: string | null;
  prioridad_id?: string;
  tipo_id?: string;
  fecha_limite?: string | null;
}

export interface Propuesta {
  titulo: string;
  detalle: string;
  proyecto_id: string | null;
  /** Por qué se eligió ese proyecto; null si lo eligió la persona o no hay. */
  motivo: string | null;
  clasificacion_auto: boolean;
  alternativas: string[];
  responsable_id: string | null;
  contraparte_id: string | null;
  prioridad_id: string | null;
  tipo_id: string | null;
  fecha_limite: string | null;
}

export interface Contexto {
  indice: Indice;
  autor: string | null;
  hoy: string;
  /** Proyecto de la página abierta: manda, salvo que la persona elija otro. */
  proyecto?: string | null;
}

export function proponer(linea: string, ajuste: Ajuste, { indice, autor, hoy, proyecto }: Contexto): Propuesta {
  const leida = entender(linea, indice, {
    autor,
    hoy,
    omitir: { fecha: ajuste.fecha_limite === null, persona: ajuste.responsable_id === null },
  });
  const manual = ajuste.proyecto_id !== undefined;
  const automatico = !manual && !proyecto && !!leida.proyecto;
  return {
    titulo: leida.titulo,
    detalle: leida.detalle ?? '',
    proyecto_id: manual ? ajuste.proyecto_id! : (proyecto ?? leida.proyecto?.id ?? null),
    motivo: automatico ? leida.proyecto!.motivo : null,
    clasificacion_auto: automatico,
    alternativas: leida.alternativas,
    responsable_id: ajuste.responsable_id === undefined ? (leida.responsable_id ?? autor) : ajuste.responsable_id,
    contraparte_id: ajuste.contraparte_id === undefined ? leida.contraparte_id : ajuste.contraparte_id,
    prioridad_id: ajuste.prioridad_id ?? leida.prioridad_id,
    tipo_id: ajuste.tipo_id ?? leida.tipo_id,
    fecha_limite: ajuste.fecha_limite === undefined ? (leida.fecha?.iso ?? null) : ajuste.fecha_limite,
  };
}

/** Al editar el texto, cada corrección sigue pegada a su línea aunque se agreguen o quiten otras. */
export function alinear(antes: string[], ahora: string[], ajustes: Ajuste[]): Ajuste[] {
  let inicio = 0;
  while (inicio < antes.length && inicio < ahora.length && antes[inicio] === ahora[inicio]) inicio++;
  let fin = 0;
  while (fin < antes.length - inicio && fin < ahora.length - inicio && antes[antes.length - 1 - fin] === ahora[ahora.length - 1 - fin]) fin++;
  return ahora.map((_, i) => {
    if (i < inicio) return ajustes[i] ?? {};
    if (i >= ahora.length - fin) return ajustes[i - ahora.length + antes.length] ?? {};
    // Línea editada en su lugar: conserva lo corregido.
    return i < antes.length - fin ? (ajustes[i] ?? {}) : {};
  });
}
