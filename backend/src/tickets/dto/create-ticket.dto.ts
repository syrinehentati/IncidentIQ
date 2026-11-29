import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  ticket_id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10_000)
  description!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  severity!: string;

  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(2_000, { each: true })
  logs!: string[];

  /** Leave empty to let the AI route the ticket. */
  @IsOptional()
  @IsUUID()
  assigned_group_id?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(1)
  temperature?: number;
}
