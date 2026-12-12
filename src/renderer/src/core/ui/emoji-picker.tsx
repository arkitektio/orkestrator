"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/core/ui/popover";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import { SmileIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmojiPickerProps {
  onChange: (value: string) => void;
  children?: ReactNode;
  /** Told when the picker opens or closes (a composer that folds keeps itself open meanwhile). */
  onOpenChange?: (open: boolean) => void;
}

export const EmojiPicker = ({ onChange, children, onOpenChange }: EmojiPickerProps) => {
  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild={!!children}>
        {children ?? (
          <SmileIcon className="h-5 w-5 text-muted-foreground hover:text-foreground transition" />
        )}
      </PopoverTrigger>
      <PopoverContent className="w-full">
        <Picker
          emojiSize={18}
          theme="light"
          data={data}
          maxFrequentRows={1}
          onEmojiSelect={(emoji: any) => onChange(emoji.native)}
        />
      </PopoverContent>
    </Popover>
  );
};
