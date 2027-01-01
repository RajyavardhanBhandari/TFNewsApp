import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { fonts, SIZE, useColors } from '../theme';
import { IconButton, T } from './core';

export function Field({ label, secureTextEntry, multiline, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: 8 }}>
      <T v="label">{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, backgroundColor: colors.surface, borderColor: focused ? colors.text : colors.line }}>
        <TextInput
          accessibilityLabel={label} placeholderTextColor={colors.muted} multiline={multiline} secureTextEntry={secureTextEntry && hidden}
          {...props}
          onFocus={(event) => { setFocused(true); props.onFocus?.(event); }} onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
          style={[{ flex: 1, minHeight: multiline ? 96 : 48, paddingHorizontal: 16, paddingVertical: 8, fontFamily: fonts.regular, fontSize: SIZE.body, color: colors.text, textAlignVertical: multiline ? 'top' : 'center' }, { outlineStyle: 'none' } as object]}
        />
        {secureTextEntry ? <IconButton name={hidden ? 'eye-outline' : 'eye-off-outline'} label={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden(!hidden)} /> : null}
      </View>
      {hint ? <T v="small" c="muted">{hint}</T> : null}
    </View>
  );
}
