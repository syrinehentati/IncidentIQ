import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class AddEntryDto {
  @IsString() @IsNotEmpty() @MaxLength(64)
  ticket_id!: string;

  @IsString() @IsNotEmpty() @MaxLength(300)
  title!: string;

  @IsString() @IsNotEmpty() @MaxLength(10_000)
  description!: string;

  @IsArray() @ArrayMaxSize(200)
  @IsString({ each: true }) @MaxLength(2_000, { each: true })
  logs!: string[];

  @IsArray() @ArrayMaxSize(20)
  @IsString({ each: true }) @MaxLength(2_000, { each: true })
  resolution!: string[];

  @IsString() @IsNotEmpty() @MaxLength(40)
  category!: string;

  @IsString() @IsNotEmpty() @MaxLength(20)
  severity!: string;

  @IsString() @IsNotEmpty() @MaxLength(40)
  detected_language!: string;
}
