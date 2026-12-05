export type Fecha = string; // 'YYYY-MM-DD'

export type Valoracion = 1 | 2 | 3 | 4 | 5;

export type Cancion = { titulo: string; enEncore?: boolean; favorita?: boolean };

export type Concierto = {
  id: string;
  artista: string;
  fecha: Fecha;
  sala: string;
  ciudad: string;
  pais: string;
  setlist: Cancion[];
  setlistfmUrl?: string;
  acompanantes: string[];
  valoracion?: Valoracion;
  nota?: string;
  favorito: boolean;
  festivalId?: string;
  emparejado: 'si' | 'no' | 'revisar';
};

export type Festival = {
  id: string;
  nombre: string;
  edicion: number;
  inicio?: Fecha; // sin días confirmados: ni inicio ni fin
  fin?: Fecha;
  ciudad: string;
  acompanantes: string[];
  valoracion?: Valoracion;
  nota?: string;
};

export type Proximo = {
  id: string;
  titulo: string;
  fecha: Fecha;
  ciudad: string;
  sala?: string;
  festivalId?: string;
  acompanantes: string[];
};

export type FilaHistoria =
  | { tipo: 'concierto'; concierto: Concierto }
  | { tipo: 'festival'; festival: Festival; conciertos: Concierto[] };
