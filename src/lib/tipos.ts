export type ClaseEstado = 'pendiente' | 'en_curso' | 'bloqueada' | 'terminada';

interface Base {
  id: string;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface Persona extends Base {
  apodos: string[];
  color: string;
  rol: 'admin' | 'miembro';
  user_id: string | null;
  /** Con lo que entra; lo escribe la función `usuarios`. */
  usuario: string | null;
}

export interface EstadoTarea extends Base {
  color: string;
  tipo: ClaseEstado;
  es_inicial: boolean;
}

export interface Prioridad extends Base {
  color: string;
  palabras_clave: string[];
  es_inicial: boolean;
}

export interface TipoTarea extends Base {
  color: string;
  palabras_clave: string[];
  es_inicial: boolean;
}

export interface Categoria extends Base {
  color: string;
}

export interface Contraparte extends Base {
  ambito: 'interna' | 'externa';
  palabras_clave: string[];
}

export interface Proyecto extends Base {
  descripcion: string;
  categoria_id: string | null;
  lider_id: string | null;
  palabras_clave: string[];
  fecha_inicio: string | null;
  fecha_fin: string | null;
}

/** Fila de la vista `tareas_vigentes`. */
export interface Tarea {
  id: string;
  titulo: string;
  proyecto_id: string | null;
  padre_id: string | null;
  responsable_id: string | null;
  creada_por: string | null;
  estado_id: string;
  prioridad_id: string;
  tipo_id: string;
  contraparte_id: string | null;
  fecha_inicio: string | null;
  fecha_limite: string | null;
  clasificacion_auto: boolean;
  completada_en: string | null;
  creado_en: string;
  actualizado_en: string;
  tiene_detalle: boolean;
  comentarios: number;
}

export interface Comentario {
  id: string;
  tarea_id: string;
  autor_id: string;
  texto: string;
  creado_en: string;
  actualizado_en: string;
}

export interface Actividad {
  id: string | number;
  tarea_id: string;
  persona_id: string | null;
  campo: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  creado_en: string;
}

export interface Maestras {
  personas: Persona[];
  estados: EstadoTarea[];
  prioridades: Prioridad[];
  tipos: TipoTarea[];
  categorias: Categoria[];
  contrapartes: Contraparte[];
  proyectos: Proyecto[];
}

export type NombreMaestra = keyof Maestras;
