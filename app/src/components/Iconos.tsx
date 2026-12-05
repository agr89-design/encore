import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { COLORES } from '../theme/tokens.ts';

// Iconos de trazo recto (extremos cuadrados), cuadrícula de 24×24.

export type NombreIcono = 'inicio' | 'estadisticas' | 'perfil' | 'buscar' | 'mas' | 'atras' | 'cerrar' | 'corazon' | 'aviso';

type Props = { nombre: NombreIcono; tamano?: number; color?: string };

export function Icono({ nombre, tamano = 24, color = COLORES.text }: Props) {
  const trazo = { stroke: color, strokeWidth: 2, strokeLinecap: 'square' as const, strokeLinejoin: 'miter' as const, fill: 'none' };
  let contenido: React.ReactNode;
  switch (nombre) {
    case 'inicio':
      contenido = <Path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" {...trazo} />;
      break;
    case 'estadisticas':
      contenido = <Path d="M4 20V11M10 20V4M16 20v-6M22 20H2" {...trazo} />;
      break;
    case 'perfil':
      contenido = (
        <>
          <Circle cx={12} cy={8} r={4} {...trazo} />
          <Path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" {...trazo} />
        </>
      );
      break;
    case 'buscar':
      contenido = (
        <>
          <Circle cx={10.5} cy={10.5} r={6.5} {...trazo} />
          <Path d="M15.5 15.5L21 21" {...trazo} />
        </>
      );
      break;
    case 'mas':
      contenido = <Path d="M12 4v16M4 12h16" {...trazo} />;
      break;
    case 'atras':
      contenido = <Path d="M20 12H5M11 5l-7 7 7 7" {...trazo} />;
      break;
    case 'cerrar':
      contenido = <Path d="M5 5l14 14M19 5L5 19" {...trazo} />;
      break;
    case 'corazon':
      contenido = <Path d="M12 20L4 12a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3z" {...trazo} />;
      break;
    case 'aviso':
      contenido = <Path d="M12 3L2 21h20zM12 10v5M12 18v1" {...trazo} />;
      break;
  }
  return (
    // Decorativo: lo oculto con aria-hidden en un View (en web, react-native-svg reenviaría props desconocidas al DOM).
    <View aria-hidden>
      <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
        {contenido}
      </Svg>
    </View>
  );
}
