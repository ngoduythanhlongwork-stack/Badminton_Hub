"use client";

import { useState } from "react";
import { TextField } from "@/components/form/fields";
import { formatMoney, parseAmount } from "@/lib/format/money";

/**
 * A money amount in whole đồng, with what was typed read back as money below it ("= 30.000 ₫"), so a
 * slipped zero shows before it is sent (critique F8). The field stays a plain number for the keyboard.
 */
export function AmountField({
  label,
  name,
  defaultValue,
  currency,
  error,
}: {
  label: string;
  name: string;
  defaultValue: number;
  currency: string;
  error?: string;
}) {
  const [raw, setRaw] = useState(String(defaultValue));
  const amount = parseAmount(raw);
  return (
    <TextField
      label={label}
      name={name}
      type="number"
      inputMode="numeric"
      min={1}
      step={1000}
      defaultValue={defaultValue}
      onChange={(event) => setRaw(event.currentTarget.value)}
      hint={amount && amount > 0 ? `= ${formatMoney(amount, currency)}` : "Tính bằng đồng."}
      error={error}
    />
  );
}
