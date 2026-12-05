import React, { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { IconoApilado } from '../components/IconoApilado.tsx';
import { Boton, Pantalla, Texto } from '../components/ui.tsx';
import { codigoCompleto, limpiarCodigo, MENSAJES, mensajeAlPedir, mensajeAlVerificar, normalizarEmail } from '../lib/acceso.ts';
import { supabase } from '../lib/supabase.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

const CAMPO = {
  height: 52,
  borderRadius: MEDIDAS.radio,
  borderWidth: 2,
  borderColor: COLORES.line2,
  backgroundColor: COLORES.surface,
  color: COLORES.text,
  paddingHorizontal: 14,
  fontFamily: FUENTES.texto,
  fontSize: 16,
} as const;

export default function Acceso() {
  const [paso, setPaso] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  async function pedirCodigo() {
    if (ocupado) return;
    const e = normalizarEmail(email);
    if (!e) {
      setMensaje(MENSAJES.emailInvalido);
      return;
    }
    setOcupado(true);
    setMensaje(null);
    try {
      // shouldCreateUser: false → registro cerrado. El mensaje es el mismo exista o no el email.
      const { error } = await supabase.auth.signInWithOtp({ email: e, options: { shouldCreateUser: false } });
      const texto = mensajeAlPedir(error);
      if (texto !== MENSAJES.demasiados && texto !== MENSAJES.sinConexion) setPaso('codigo');
      setMensaje(texto);
    } catch {
      setMensaje(MENSAJES.sinConexion);
    } finally {
      setOcupado(false);
    }
  }

  async function entrar() {
    if (ocupado) return;
    const e = normalizarEmail(email);
    if (!e) {
      setMensaje(MENSAJES.emailInvalido);
      return;
    }
    if (!codigoCompleto(codigo)) {
      setMensaje(MENSAJES.codigoIncompleto);
      return;
    }
    setOcupado(true);
    setMensaje(null);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: e, token: limpiarCodigo(codigo), type: 'email' });
      if (error) setMensaje(mensajeAlVerificar(error));
      // Si va bien, la sesión cambia y la navegación lleva a Inicio sola.
    } catch {
      setMensaje(MENSAJES.sinConexion);
    } finally {
      setOcupado(false);
    }
  }

  function cambiarEmail() {
    setPaso('email');
    setCodigo('');
    setMensaje(null);
  }

  return (
    <Pantalla>
      <View style={{ gap: 12, marginTop: 24 }}>
        <IconoApilado tamano={72} />
        <Texto variante="etiqueta">Acceso privado</Texto>
        <Text accessibilityRole="header" style={{ fontFamily: FUENTES.titulo, fontSize: 60, lineHeight: 62, color: COLORES.text, textTransform: 'uppercase' }}>
          Encore
        </Text>
        <Texto color={COLORES.muted}>Entra con tu email. Sin contraseñas: te mando un código.</Texto>
      </View>

      <View style={{ gap: 6, marginTop: 28 }}>
        {paso === 'email' ? (
          <>
            <Text nativeID="etiqueta-email" style={{ fontFamily: FUENTES.textoMedio, fontSize: 13, color: COLORES.muted }}>
              Email
            </Text>
            <TextInput
              accessibilityLabelledBy="etiqueta-email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              maxLength={254}
              placeholder="tu@email.com"
              placeholderTextColor={COLORES.muted}
              onSubmitEditing={pedirCodigo}
              style={CAMPO}
            />
          </>
        ) : (
          <>
            <Text nativeID="etiqueta-codigo" style={{ fontFamily: FUENTES.textoMedio, fontSize: 13, color: COLORES.muted }}>
              Código de 6 dígitos
            </Text>
            <TextInput
              accessibilityLabelledBy="etiqueta-codigo"
              value={codigo}
              onChangeText={(t) => setCodigo(limpiarCodigo(t))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={12}
              placeholder="000000"
              placeholderTextColor={COLORES.muted}
              onSubmitEditing={entrar}
              style={[CAMPO, { letterSpacing: 6, fontSize: 20 }]}
            />
          </>
        )}
      </View>

      {mensaje ? (
        <View style={{ marginTop: 14 }} accessibilityLiveRegion="polite">
          <Texto variante="secundario">{mensaje}</Texto>
        </View>
      ) : null}

      <View style={{ gap: 12, marginTop: 24 }}>
        {ocupado ? (
          <View style={{ height: MEDIDAS.botonAlto, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={COLORES.accent} />
          </View>
        ) : paso === 'email' ? (
          <Boton texto="Enviarme un código" tipo="principal" onPress={pedirCodigo} />
        ) : (
          <>
            <Boton texto="Entrar" tipo="principal" onPress={entrar} />
            <Boton texto="Cambiar de email" tipo="secundario" onPress={cambiarEmail} />
          </>
        )}
      </View>
    </Pantalla>
  );
}
