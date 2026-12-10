import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  InternalServerErrorException,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from './auth';
import { DbService } from './db.service';

@Controller('notes')
@UseGuards(AuthGuard)
export class NotesController {
  constructor(private db: DbService) {}

  // Notițele mele, cu căutare după titlu (Varianta 10: titlu, max 100 caractere)
  @Get()
  async list(@Req() req, @Query('search') search = '') {
    const term = typeof search === 'string' ? search : '';
    if (term.length > 100) {
      throw new BadRequestException('Textul de căutare nu poate depăși 100 de caractere');
    }
    try {
      const result = await this.db.query(
        `SELECT id, title, content, is_public, created_at FROM notes
         WHERE user_id = $1 AND title ILIKE $2
         ORDER BY id DESC`,
        [req.user.sub, `%${term}%`],
      );
      return result.rows;
    } catch {
      throw new InternalServerErrorException('Eroare la încărcarea notițelor');
    }
  }

  // Notițele publice ale tuturor utilizatorilor
  @Get('public')
  async listPublic() {
    const result = await this.db.query(
      `SELECT n.id, n.title, n.content, n.created_at, u.username
       FROM notes n JOIN users u ON u.id = n.user_id
       WHERE n.is_public ORDER BY n.id DESC`,
    );
    return result.rows;
  }

  @Get(':id')
  async get(@Req() req, @Param('id', ParseIntPipe) id: number) {
    const result = await this.db.query(
      'SELECT id, title, content, is_public, created_at FROM notes WHERE id = $1 AND user_id = $2',
      [id, req.user.sub],
    );
    if (result.rows.length === 0) {
      throw new NotFoundException('Notița nu există');
    }
    return result.rows[0];
  }

  @Post()
  async create(@Req() req, @Body() body: { title: string; content: string; isPublic?: boolean }) {
    if (
      typeof body?.title !== 'string' ||
      typeof body?.content !== 'string' ||
      !body.title ||
      !body.content
    ) {
      throw new BadRequestException('Completează titlul și conținutul');
    }
    const result = await this.db.query(
      `INSERT INTO notes (user_id, title, content, is_public) VALUES ($1, $2, $3, $4)
       RETURNING id, title, content, is_public, created_at`,
      [req.user.sub, body.title, body.content, !!body.isPublic],
    );
    return result.rows[0];
  }

  @Delete(':id')
  async remove(@Req() req, @Param('id', ParseIntPipe) id: number) {
    const result = await this.db.query(
      'DELETE FROM notes WHERE id = $1 AND user_id = $2',
      [id, req.user.sub],
    );
    if (result.rowCount === 0) {
      throw new NotFoundException('Notița nu există');
    }
    return { deleted: true };
  }
}
