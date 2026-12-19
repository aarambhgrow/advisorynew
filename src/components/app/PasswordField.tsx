"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PasswordField({
  id,
  value,
  onChange,
  configured,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  configured?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  const masked = configured && !value;
  return (
    <div className="flex gap-2">
      <Input
        id={id}
        type={visible && value ? "text" : "password"}
        value={value}
        placeholder={masked ? "Saved secret is hidden" : placeholder}
        autoComplete="new-password"
        onChange={(event) => onChange(event.target.value)}
      />
      <Button type="button" variant="outline" size="icon" aria-label={visible ? "Hide secret" : "Reveal newly typed secret"} onClick={() => setVisible((current) => !current)} disabled={!value}>
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}
