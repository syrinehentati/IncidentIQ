import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CATEGORIES } from '../../analysis/analysis.service';
import {
  RESOLUTION_OUTCOMES,
  type ResolutionOutcome,
} from '../entites/ticket.entity';

export class ResolveTicketDto {
  /** The steps that actually fixed the incident. */
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(2000, { each: true })
  resolution!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  root_cause?: string;

  /** Corrects the AI's category, if it was wrong. */
  @IsOptional()
  @IsIn(CATEGORIES)
  category?: string;

  /** If omitted, inferred by comparing the steps with the AI's suggestion. */
  @IsOptional()
  @IsIn(RESOLUTION_OUTCOMES)
  outcome?: ResolutionOutcome;

  @IsOptional()
  @IsBoolean()
  add_to_knowledge_base?: boolean;
}
