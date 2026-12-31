; ---------------------------------------------------------------------------
; COUNT BINFACE - THE UNFAIR RACE TO WESTMINSTER
; Sinclair ZX Spectrum 48K
;
; A reduced build of the arcade game: one screen, one rival, the parry duel,
; Bridge Bolt over the Thames, the war chest, the division bell and the count.
;
; Character-cell graphics on the 32x24 grid, which is what a 48K machine
; wants. Binface and the rival are 2x3 cells (16x24 pixels).
;
; O left   P right   Z parry   C bridge   SPACE continue
; ---------------------------------------------------------------------------

SCREEN      EQU 16384
ATTRS       EQU 22528
FONT        EQU 15360           ; CHARS: glyph = FONT + code*8
FRAMES      EQU 23672

PROW        EQU 15              ; Binface occupies rows 15,16,17
BROW        EQU 3               ; the rival hovers at rows 3,4,5
GNDROW      EQU 18              ; the embankment
HUDROWS     EQU 2               ; rows 0 and 1 belong to the HUD
WATL        EQU 12              ; water spans columns 12..17
WATR        EQU 17
REFLECT     EQU 150             ; thousands of pounds per parry
STARTCHEST  EQU 4000

; attributes: FLASH*128 + BRIGHT*64 + PAPER*8 + INK
ABIN        EQU 71              ; bright white
ABORIS      EQU 70              ; bright yellow
APIE        EQU 66              ; bright red
AFRIEND     EQU 69              ; bright cyan
AGND        EQU 6               ; yellow
AWATER      EQU 65              ; bright blue
APLANK      EQU 71              ; bright white
AHUD        EQU 68              ; bright green
AWHITE      EQU 7

            ORG 32768

; ===========================================================================
; entry
; ===========================================================================
MAIN        di
            ld sp,32700
            ei
            ld hl,(FRAMES)
            ld a,h
            or l
            jr nz,MSEED
            ld hl,7
MSEED       ld (SEED),hl

MTITLE      call TITLE
            call NEWGAME
            call PLAY
            call COUNT
            jr MTITLE

; ===========================================================================
; screen primitives
; ===========================================================================
; B=row (0-23), C=col (0-31)  ->  HL = address of the cell's top pixel line
SCRADDR     ld a,b
            and 24
            or 64
            ld h,a
            ld a,b
            and 7
            rrca
            rrca
            rrca
            add a,c
            ld l,a
            ret

; B=row, C=col -> HL = attribute address. Destroys DE.
ATTRADDR    ld h,0
            ld l,b
            add hl,hl
            add hl,hl
            add hl,hl
            add hl,hl
            add hl,hl
            ld d,0
            ld e,c
            add hl,de
            ld de,ATTRS
            add hl,de
            ret

; DE=8 bytes of pixels, B=row, C=col. Advances DE by 8, preserves B and C.
DRAWCELL    push bc
            call SCRADDR
            ld b,8
DCL1        ld a,(de)
            ld (hl),a
            inc de
            inc h
            djnz DCL1
            pop bc
            ret

; B=row, C=col. Blanks one cell.
CLRCELL     push bc
            call SCRADDR
            ld b,8
            xor a
CCL1        ld (hl),a
            inc h
            djnz CCL1
            pop bc
            ret

; DE=sprite data, B=row, C=col, (SPW)=width, (SPH)=height in cells.
DRAWSPR     ld a,c
            ld (SPCOL),a
DSROW       ld a,(SPCOL)
            ld c,a
            ld a,(SPW)
            ld (SPCNT),a
DSCOL       call DRAWCELL
            inc c
            ld hl,SPCNT
            dec (hl)
            jr nz,DSCOL
            inc b
            ld hl,SPH
            dec (hl)
            jr nz,DSROW
            ret

; B=row, C=col, (SPW)=width, (SPH)=height. Blanks a block of cells.
CLRSPR      ld a,c
            ld (SPCOL),a
CSROW       ld a,(SPCOL)
            ld c,a
            ld a,(SPW)
            ld (SPCNT),a
CSCOL       call CLRCELL
            inc c
            ld hl,SPCNT
            dec (hl)
            jr nz,CSCOL
            inc b
            ld hl,SPH
            dec (hl)
            jr nz,CSROW
            ret

; B=row, C=col, (SPW)=width, (SPH)=height, (SPATT)=attribute.
ATTRSPR     ld a,c
            ld (SPCOL),a
ASROW       push bc
            call ATTRADDR
            ld a,(SPW)
            ld b,a
            ld a,(SPATT)
ASCOL       ld (hl),a
            inc hl
            djnz ASCOL
            pop bc
            inc b
            ld hl,SPH
            dec (hl)
            jr nz,ASROW
            ret

; A=character, B=row, C=col. Prints and advances C.
PRCHAR      push af
            push hl
            push de
            push bc
            ld l,a
            ld h,0
            add hl,hl
            add hl,hl
            add hl,hl
            ld de,FONT
            add hl,de
            ex de,hl
            call SCRADDR
            ld b,8
PCH1        ld a,(de)
            ld (hl),a
            inc de
            inc h
            djnz PCH1
            pop bc
            pop de
            pop hl
            pop af
            inc c
            ret

; HL=zero-terminated string, B=row, C=col.
PRSTR       ld a,(hl)
            or a
            ret z
            inc hl
            call PRCHAR
            jr PRSTR

; HL=value (0-65535), B=row, C=col. Prints decimal, no leading zeros.
PRNUM       xor a
            ld (NZF),a
            ld de,10000
            call PRDIG
            ld de,1000
            call PRDIG
            ld de,100
            call PRDIG
            ld de,10
            call PRDIG
            ld a,l
            add a,48
            jp PRCHAR

PRDIG       ld a,255
PRD1        inc a
            or a
            sbc hl,de
            jr nc,PRD1
            add hl,de
            or a
            jr nz,PRD2
            ld a,(NZF)
            or a
            ret z                   ; still leading zeros: print nothing
            xor a
PRD2        push af
            ld a,1
            ld (NZF),a
            pop af
            add a,48
            jp PRCHAR

; ===========================================================================
; sound: HL = period, DE = length
; ===========================================================================
BEEPER      ld a,(BORDC)
            xor 16
            ld (BORDC),a
            out (254),a
            push hl
BP1         dec hl
            ld a,h
            or l
            jr nz,BP1
            pop hl
            dec de
            ld a,d
            or e
            jr nz,BEEPER
            ld a,0
            out (254),a
            ret

SFXPARRY    ld hl,100
            ld de,40
            jp BEEPER
SFXHURT     ld hl,600
            ld de,24
            jp BEEPER
SFXPLANK    ld hl,300
            ld de,8
            jp BEEPER
SFXTICK     ld hl,180
            ld de,3
            jp BEEPER

; ===========================================================================
; random: returns A
; ===========================================================================
RANDOM      ld hl,(SEED)
            ld a,h
            rrca
            xor l
            ld l,h
            ld h,a
            ld (SEED),hl
            ret

; ===========================================================================
; clear screen
; ===========================================================================
CLS         ld hl,SCREEN
            ld de,SCREEN+1
            ld bc,6143
            ld (hl),0
            ldir
            ld hl,ATTRS
            ld de,ATTRS+1
            ld bc,767
            ld (hl),AWHITE
            ldir
            xor a
            ld (BORDC),a
            out (254),a
            ret

; ===========================================================================
; title screen
; ===========================================================================
TITLE       call CLS
            ld b,2
            ld c,9
            ld hl,TXTT1
            call PRSTR
            ld b,4
            ld c,6
            ld hl,TXTT2
            call PRSTR
            ld b,6
            ld c,4
            ld hl,TXTT3
            call PRSTR

            ld b,2
            ld c,9
            ld a,ABIN
            ld (SPATT),a
            ld a,14
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            ld b,4
            ld c,6
            ld a,ABORIS
            ld (SPATT),a
            ld a,20
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR

            ld de,SPRBIN            ; Binface, large as life
            ld b,9
            ld c,8
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call DRAWSPR
            ld b,9
            ld c,8
            ld a,ABIN
            ld (SPATT),a
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call ATTRSPR

            ld de,SPRBORIS
            ld b,9
            ld c,22
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call DRAWSPR
            ld b,9
            ld c,22
            ld a,ABORIS
            ld (SPATT),a
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call ATTRSPR

            ld b,14
            ld c,2
            ld hl,TXTK1
            call PRSTR
            ld b,16
            ld c,2
            ld hl,TXTK2
            call PRSTR
            ld b,17
            ld c,2
            ld hl,TXTK3
            call PRSTR
            ld b,19
            ld c,1
            ld hl,TXTK4
            call PRSTR
            ld b,21
            ld c,5
            ld hl,TXTSTART
            call PRSTR

TWAIT       call RANDOM             ; keep stirring the seed while we wait
            ld bc,32766             ; 0x7FFE: SPACE is bit 0
            in a,(c)
            and 1
            jr z,TWAIT              ; still held from last time: wait it out
TWAIT2      call RANDOM
            ld bc,32766
            in a,(c)
            and 1
            jr nz,TWAIT2
            ret

; wait for SPACE to be released, then pressed
WAITSPC     ld bc,32766
WS1         in a,(c)
            and 1
            jr z,WS1
WS2         in a,(c)
            and 1
            jr nz,WS2
            ret

; ===========================================================================
; set up a new race
; ===========================================================================
NEWGAME     ld hl,STARTCHEST
            ld (CHEST),hl
            ld a,4
            ld (HP),a
            ld a,75
            ld (BELL),a
            ld a,50
            ld (TICK),a
            xor a
            ld (PARRY),a
            ld (PARRYCD),a
            ld (PLANKS),a
            ld (ENDF),a
            ld (INVUL),a
            ld (PARRYOK),a
            ld (PARRYTRY),a
            ld (MOVEDLY),a
            ld a,8
            ld (METER),a
            ld a,4
            ld (PCOL),a
            ld (PCOLO),a
            ld a,20
            ld (BCOL),a
            ld (BCOLO),a
            ld a,1
            ld (BDIR),a
            ld a,40
            ld (FIREDLY),a

            ld hl,PIES              ; four pie slots, all free
            ld b,24
NG1         ld (hl),0
            inc hl
            djnz NG1

            call CLS
            call DRAWSCENE
            ret

; ---------------------------------------------------------------------------
; the static scene: HUD labels, embankment and the water gap
; ---------------------------------------------------------------------------
DRAWSCENE   ld b,0
            ld c,0
            ld hl,TXTHUD1
            call PRSTR
            ld b,1
            ld c,0
            ld hl,TXTHUD2
            call PRSTR
            ld b,0
            ld c,0
            ld a,AHUD
            ld (SPATT),a
            ld a,32
            ld (SPW),a
            ld a,2
            ld (SPH),a
            call ATTRSPR

            ld c,0                  ; embankment along row 18
DS1         ld a,c
            cp WATL
            jr c,DSLAND
            cp WATR+1
            jr nc,DSLAND
            ld de,SPRWATER          ; the Thames
            ld b,GNDROW
            push bc
            call DRAWCELL
            pop bc
            push bc
            ld a,AWATER
            ld (SPATT),a
            ld a,1
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            pop bc
            jr DSNEXT
DSLAND      ld de,SPRGND
            ld b,GNDROW
            push bc
            call DRAWCELL
            pop bc
            push bc
            ld a,AGND
            ld (SPATT),a
            ld a,1
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            pop bc
DSNEXT      inc c
            ld a,c
            cp 32
            jr c,DS1

            ld c,0                  ; the river wall below
DS2         ld de,SPRGND
            ld b,GNDROW+1
            push bc
            call DRAWCELL
            pop bc
            push bc
            ld a,AGND
            ld (SPATT),a
            ld a,1
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            pop bc
            inc c
            ld a,c
            cp 32
            jr c,DS2
            ret

; ===========================================================================
; the race itself
; ===========================================================================
PLAY        halt
            call ERASEALL
            call INPUT
            call MOVEBORIS
            call MOVEPIES
            call FIREPIE
            call TIMERS
            call DRAWALL
            call HUD
            ld a,(ENDF)
            or a
            jr z,PLAY
            ret

; ---------------------------------------------------------------------------
ERASEALL    ld a,(PCOLO)            ; Binface
            ld c,a
            ld b,PROW
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call CLRSPR
            ld a,(BCOLO)            ; the rival
            ld c,a
            ld b,BROW
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call CLRSPR

            ld ix,PIES              ; and every pie in flight
            ld b,4
EA1         push bc
            ld a,(ix+0)
            or a
            jr z,EA2
            ld c,(ix+4)
            ld b,(ix+5)
            call CLRCELL
EA2         pop bc
            ld de,6
            add ix,de
            djnz EA1
            ret

; ---------------------------------------------------------------------------
INPUT       ld a,(MOVEDLY)
            or a
            jr z,INMOVE
            dec a
            ld (MOVEDLY),a
            jr INKEYS

INMOVE      ld bc,57342             ; 0xDFFE: P=bit0, O=bit1
            in a,(c)
            ld e,a
            bit 1,e
            jr nz,INRIGHT
            ld a,(PCOL)             ; O: step left
            or a
            jr z,INRIGHT
            dec a
            call CANSTAND
            jr nc,INRIGHT
            ld (PCOL),a
            ld a,4
            ld (MOVEDLY),a
            jr INKEYS
INRIGHT     bit 0,e
            jr nz,INKEYS
            ld a,(PCOL)             ; P: step right
            cp 30
            jr nc,INKEYS
            inc a
            call CANSTAND
            jr nc,INKEYS
            ld (PCOL),a
            ld a,4
            ld (MOVEDLY),a

INKEYS      ld bc,65278             ; 0xFEFE: Z=bit1, C=bit3
            in a,(c)
            ld e,a

            ld a,(PARRYCD)          ; Z: the lid
            or a
            jr nz,INPCD
            bit 1,e
            jr nz,INBRIDGE
            ld a,6
            ld (PARRY),a
            ld a,14
            ld (PARRYCD),a
            ld a,(PARRYTRY)
            inc a
            ld (PARRYTRY),a
            jr INBRIDGE
INPCD       dec a
            ld (PARRYCD),a

INBRIDGE    bit 3,e                 ; C: Bridge Bolt
            ret nz
            ld a,(METER)
            or a
            ret z
            ld a,(PCOL)             ; plank goes in front of him
            inc a
            inc a
            cp WATL
            ret c
            cp WATR+1
            ret nc
            sub WATL
            ld b,a
            ld a,1
            jr z,INB2
INB1        add a,a
            djnz INB1
INB2        ld c,a
            ld a,(PLANKS)
            and c
            ret nz                  ; already bridged
            ld a,(PLANKS)
            or c
            ld (PLANKS),a
            ld a,(METER)
            dec a
            ld (METER),a
            call DRAWPLANKS
            call SFXPLANK
            ret

; A = column. Carry set if Binface may stand with his left foot there.
; He is two cells wide, so both columns must be solid.
CANSTAND    push bc
            push af
            call COLSOLID
            jr nc,CSNO
            pop af
            push af
            inc a
            call COLSOLID
            jr nc,CSNO
            pop af
            pop bc
            scf
            ret
CSNO        pop af
            pop bc
            or a
            ret

; A = column. Carry set if that column is land or bridged.
COLSOLID    push af
            push bc
            cp WATL
            jr c,CSYES
            cp WATR+1
            jr nc,CSYES
            sub WATL
            ld b,a
            ld a,1
            jr z,CS2
CS1         add a,a
            djnz CS1
CS2         ld c,a
            ld a,(PLANKS)
            and c
            jr z,CSNO2
CSYES       pop bc
            pop af
            scf
            ret
CSNO2       pop bc
            pop af
            or a
            ret

; ---------------------------------------------------------------------------
DRAWPLANKS  ld c,WATL
DP1         ld a,c
            sub WATL
            ld b,a
            ld a,1
            jr z,DP3
DP2         add a,a
            djnz DP2
DP3         ld b,a
            ld a,(PLANKS)
            and b
            jr z,DP4
            push bc
            ld de,SPRPLANK
            ld b,GNDROW
            call DRAWCELL
            pop bc
            push bc
            ld b,GNDROW
            ld a,APLANK
            ld (SPATT),a
            ld a,1
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            pop bc
DP4         inc c
            ld a,c
            cp WATR+1
            jr c,DP1
            ret

; ---------------------------------------------------------------------------
MOVEBORIS   ld a,(BMOVE)
            or a
            jr z,MB1
            dec a
            ld (BMOVE),a
            ret
MB1         ld a,6
            ld (BMOVE),a
            ld a,(BDIR)
            ld e,a
            ld a,(BCOL)
            add a,e
            cp 1
            jr c,MBFLIP
            cp 29
            jr nc,MBFLIP
            ld (BCOL),a
            ret
MBFLIP      ld a,(BDIR)
            neg
            ld (BDIR),a
            ret

; ---------------------------------------------------------------------------
FIREPIE     ld a,(FIREDLY)
            or a
            jr z,FP1
            dec a
            ld (FIREDLY),a
            ret
FP1         call RANDOM
            and 31
            add a,28
            ld (FIREDLY),a
            ld ix,PIES              ; find a free slot
            ld b,4
FP2         ld a,(ix+0)
            or a
            jr z,FP3
            ld de,6
            add ix,de
            djnz FP2
            ret
FP3         ld (ix+0),1             ; enemy pie
            ld a,(BCOL)
            ld (ix+1),a
            ld a,BROW+3
            ld (ix+2),a
            ld a,(PCOL)             ; drift toward Binface
            ld e,a
            ld a,(BCOL)
            cp e
            jr z,FP4
            jr c,FPRIGHT
            ld (ix+3),255
            jr FP5
FPRIGHT     ld (ix+3),1
            jr FP5
FP4         ld (ix+3),0
FP5         ld a,(ix+1)
            ld (ix+4),a
            ld a,(ix+2)
            ld (ix+5),a
            ret

; ---------------------------------------------------------------------------
MOVEPIES    ld a,(PIEDLY)
            or a
            jr z,MP0
            dec a
            ld (PIEDLY),a
            ret
MP0         ld a,3
            ld (PIEDLY),a
            ld ix,PIES
            ld b,4
MP1         push bc
            ld a,(ix+0)
            or a
            jp z,MPNEXT
            ld a,(ix+1)             ; remember where it was
            ld (ix+4),a
            ld a,(ix+2)
            ld (ix+5),a
            ld a,(ix+0)
            cp 2
            jr z,MPFRIEND

            ld a,(ix+2)             ; enemy pie falls
            inc a
            ld (ix+2),a
            ld e,(ix+3)
            ld a,(ix+1)
            add a,e
            cp 32
            jr nc,MPKILL
            ld (ix+1),a
            ld a,(ix+2)
            cp GNDROW
            jr nc,MPKILL
            call PIEHITS
            jp MPNEXT

MPFRIEND    ld a,(ix+2)             ; parried pie climbs back
            dec a
            ld (ix+2),a
            cp BROW+3
            jr nc,MPNEXT
            cp HUDROWS              ; it must not fly up through the HUD
            jr c,MPKILL
            call PIEONBORIS
            jp MPNEXT

MPKILL      ld c,(ix+4)
            ld b,(ix+5)
            call CLRCELL
            ld (ix+0),0
MPNEXT      pop bc
            ld de,6
            add ix,de
            djnz MP1
            ret

; Does this enemy pie meet Binface, and is the lid up?
PIEHITS     ld a,(ix+2)
            cp PROW
            ret c                   ; still above him
            ld e,a
            ld a,(ix+1)
            ld d,a
            ld a,(PCOL)
            cp d
            jr z,PH1
            inc a
            cp d
            ret nz                  ; wrong column
PH1         ld a,(PARRY)
            or a
            jr z,PHHURT
            ld (ix+0),2             ; parried: send it back
            ld a,(PARRYOK)
            inc a
            ld (PARRYOK),a
            ld hl,(CHEST)
            ld de,REFLECT
            or a
            sbc hl,de
            jr nc,PH2
            ld hl,0
PH2         ld (CHEST),hl
            call SFXPARRY
            ret
PHHURT      ld a,(INVUL)
            or a
            jr nz,PHGONE
            ld a,(HP)
            dec a
            ld (HP),a
            ld a,40
            ld (INVUL),a
            call SFXHURT
PHGONE      ld c,(ix+4)
            ld b,(ix+5)
            call CLRCELL
            ld (ix+0),0
            ret

; Has a parried pie reached the rival?
PIEONBORIS  ld a,(ix+2)
            cp BROW+3
            ret nc
            ld a,(ix+1)
            ld d,a
            ld a,(BCOL)
            cp d
            jr z,POB1
            inc a
            cp d
            ret nz
POB1        ld c,(ix+4)
            ld b,(ix+5)
            call CLRCELL
            ld (ix+0),0
            call SFXPARRY
            ret

; ---------------------------------------------------------------------------
TIMERS      ld a,(PARRY)
            or a
            jr z,TM1
            dec a
            ld (PARRY),a
TM1         ld a,(INVUL)
            or a
            jr z,TM2
            dec a
            ld (INVUL),a
TM2         ld a,(METERD)           ; the meter trickles back
            or a
            jr nz,TM2B
            ld a,(METER)
            cp 8
            jr nc,TM3
            inc a
            ld (METER),a
            ld a,100
            ld (METERD),a
            jr TM3
TM2B        dec a
            ld (METERD),a

TM3         ld a,(TICK)             ; the division bell
            dec a
            ld (TICK),a
            jr nz,TM4
            ld a,50
            ld (TICK),a
            ld a,(BELL)
            or a
            jr z,TM4
            dec a
            ld (BELL),a

TM4         ld hl,(CHEST)           ; end conditions
            ld a,h
            or l
            jr nz,TM5
            ld a,1
            ld (ENDF),a
            ret
TM5         ld a,(HP)
            or a
            jr nz,TM6
            ld a,2
            ld (ENDF),a
            ret
TM6         ld a,(BELL)
            or a
            ret nz
            ld a,3
            ld (ENDF),a
            ret

; ---------------------------------------------------------------------------
DRAWALL     ld ix,PIES
            ld b,4
DA1         push bc
            ld a,(ix+0)
            or a
            jr z,DA3
            ld c,(ix+1)
            ld b,(ix+2)
            push bc
            ld de,SPRPIE
            call DRAWCELL
            pop bc
            push bc
            ld a,(ix+0)
            cp 2
            ld a,APIE
            jr nz,DA2
            ld a,AFRIEND
DA2         ld (SPATT),a
            ld a,1
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR
            pop bc
DA3         pop bc
            ld de,6
            add ix,de
            djnz DA1

            ld a,(BCOL)             ; the rival
            ld c,a
            ld (BCOLO),a
            ld b,BROW
            ld de,SPRBORIS
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call DRAWSPR
            ld a,(BCOL)
            ld c,a
            ld b,BROW
            ld a,ABORIS
            ld (SPATT),a
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call ATTRSPR

            ld a,(INVUL)            ; Binface, flashing if just hit
            and 4
            jr nz,DAEND
            ld a,(PCOL)
            ld c,a
            ld b,PROW
            ld de,SPRBIN
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call DRAWSPR
            ld a,(PCOL)
            ld c,a
            ld b,PROW
            ld a,(PARRY)            ; the lid flares during the window
            or a
            ld a,ABIN
            jr z,DA4
            ld a,AFRIEND
DA4         ld (SPATT),a
            ld a,2
            ld (SPW),a
            ld a,3
            ld (SPH),a
            call ATTRSPR
DAEND       ld a,(PCOL)
            ld (PCOLO),a
            ret

; ---------------------------------------------------------------------------
HUD         ld b,0                  ; war chest, in whole pounds
            ld c,6
            ld hl,(CHEST)
            call PRNUM
            ld a,48
            call PRCHAR
            call PRCHAR
            call PRCHAR
            ld a,32
            call PRCHAR
            call PRCHAR
            call PRCHAR

            ld b,0                  ; the division bell
            ld c,25
            ld a,(BELL)
            ld h,0
            ld l,a
            call PRNUM
            ld a,32
            call PRCHAR
            call PRCHAR

            ld b,1
            ld c,4
            ld a,(HP)
            ld h,0
            ld l,a
            call PRNUM
            ld a,32
            call PRCHAR
            ld b,1
            ld c,16
            ld a,(METER)
            ld h,0
            ld l,a
            call PRNUM
            ld a,32
            call PRCHAR
            ld b,1
            ld c,27
            ld a,(PARRYOK)
            ld h,0
            ld l,a
            call PRNUM
            ld a,32
            call PRCHAR
            call PRCHAR
            ret

; ===========================================================================
; the count
; ===========================================================================
COUNT       call CLS
            ld b,0
            ld c,10
            ld hl,TXTCOUNT
            call PRSTR
            ld b,2
            ld c,2
            ld hl,TXTOFF1
            call PRSTR
            ld b,3
            ld c,2
            ld hl,TXTOFF2
            call PRSTR

            ld a,(ENDF)             ; why the race ended
            cp 1
            jr nz,CN1
            ld hl,TXTBROKE
            jr CN3
CN1         cp 2
            jr nz,CN2
            ld hl,TXTLOST
            jr CN3
CN2         ld hl,TXTSLIP
CN3         ld b,5
            ld c,2
            call PRSTR

            ; chance of a close call: parry accuracy, plus the chest
            ld a,(PARRYOK)
            ld l,a
            ld h,0
            add hl,hl               ; two points a parry
            ld a,h
            or a
            jr z,CN4
            ld l,255
CN4         ld a,l
            cp 40
            jr c,CN5
            ld a,40
CN5         ld e,a
            ld hl,(CHEST)           ; bankrupting him is worth 15 more
            ld a,h
            or l
            jr nz,CN6
            ld a,e
            add a,15
            ld e,a
CN6         ld a,e
            cp 55
            jr c,CN7
            ld a,55
CN7         ld (CHANCE),a

            call RANDOM
            ld e,a
            ld a,(CHANCE)
            ld d,a
            ld a,e
            and 63                  ; 0..63 against a 0..55 chance
            cp d
            jr nc,CNLAND
            ld a,1
            ld (CLOSE),a
            jr CNVOTES
CNLAND      xor a
            ld (CLOSE),a

CNVOTES     call RANDOM             ; the establishment total
            ld h,0
            ld l,a
            ld de,17200
            add hl,de
            ld (VVALS),hl
            ld a,(CLOSE)
            or a
            jr z,CNWIDE
            call RANDOM             ; a few hundred votes in it
            and 1
            ld h,a
            call RANDOM
            ld l,a
            ld de,80
            add hl,de
            ex de,hl
            ld hl,(VVALS)
            or a
            sbc hl,de
            ld (VVALS+2),hl
            jr CNREST
CNWIDE      call RANDOM
            ld h,0
            ld l,a
            add hl,hl
            add hl,hl
            ld de,1100
            add hl,de
            ld (VVALS+2),hl
CNREST      call RANDOM
            ld h,0
            ld l,a
            add hl,hl
            ld de,5600
            add hl,de
            ld (VVALS+4),hl
            call RANDOM
            ld h,0
            ld l,a
            ld de,2100
            add hl,de
            ld (VVALS+6),hl

            ld b,8                  ; the four rows
            ld c,2
            ld hl,TXTC1
            call PRSTR
            ld b,11
            ld c,2
            ld hl,TXTC2
            call PRSTR
            ld b,14
            ld c,2
            ld hl,TXTC3
            call PRSTR
            ld b,17
            ld c,2
            ld hl,TXTC4
            call PRSTR

            ld b,11                 ; Binface in cyan
            ld c,2
            ld a,AFRIEND
            ld (SPATT),a
            ld a,28
            ld (SPW),a
            ld a,1
            ld (SPH),a
            call ATTRSPR

            ld hl,0                 ; tick the bundles up, one at a time
            ld (SVALS),hl
            ld (SVALS+2),hl
            ld (SVALS+4),hl
            ld (SVALS+6),hl
CNTICK      xor a
            ld (CDONE),a
            ld (CIDX),a
CNT1        call CNSTEP
            ld a,(CIDX)
            inc a
            ld (CIDX),a
            cp 4
            jr c,CNT1
            call SFXTICK
            halt
            ld a,(CDONE)
            or a
            jr nz,CNTICK

            ld a,(CLOSE)            ; the verdict
            or a
            jr z,CNSLIDE
            ld hl,TXTCLOSE
            ld b,21
            ld c,2
            call PRSTR
            ld hl,TXTCLOSE2
            ld b,22
            ld c,2
            call PRSTR
            jr CNEND
CNSLIDE     ld hl,TXTSLIDE
            ld b,21
            ld c,2
            call PRSTR
            ld hl,TXTSLIDE2
            ld b,22
            ld c,2
            call PRSTR
CNEND       ld b,21
            ld c,2
            ld a,ABORIS
            ld (SPATT),a
            ld a,30
            ld (SPW),a
            ld a,2
            ld (SPH),a
            call ATTRSPR
CNWAIT      call WAITSPC
            ret

; Advance candidate (CIDX) by one bundle and reprint its total.
; Sets CDONE if it still has further to go.
CNSTEP      ld a,(CIDX)             ; work out where this row's two totals live
            add a,a
            ld e,a
            ld d,0
            ld hl,SVALS
            add hl,de
            ld (CSPTR),hl
            ld hl,VVALS
            add hl,de
            ld (CVPTR),hl

            ld hl,(CSPTR)           ; BC = shown so far
            ld c,(hl)
            inc hl
            ld b,(hl)
            ld hl,(CVPTR)           ; DE = the real total
            ld e,(hl)
            inc hl
            ld d,(hl)
            ld h,b
            ld l,c
            or a
            sbc hl,de
            ret nc                  ; this one is fully counted

            ld a,1
            ld (CDONE),a
            ld h,b                  ; shown + one bundle
            ld l,c
            ld bc,137
            add hl,bc
            push hl
            ld hl,(CVPTR)
            ld e,(hl)
            inc hl
            ld d,(hl)
            pop hl
            push hl
            or a
            sbc hl,de
            pop hl
            jr c,CNSSTORE
            ex de,hl                ; overshot: stop exactly on the total
CNSSTORE    ld a,l
            ld (TMPV),a
            ld a,h
            ld (TMPV+1),a
            ld hl,(CSPTR)
            ld a,(TMPV)
            ld (hl),a
            inc hl
            ld a,(TMPV+1)
            ld (hl),a

            ld a,(CIDX)             ; row 9, 12, 15 or 18
            ld b,a
            add a,a
            add a,b
            add a,9
            ld b,a
            ld c,20
            ld hl,(TMPV)
            call PRNUM
            ld a,32
            call PRCHAR
            ret

; ===========================================================================
; text
; ===========================================================================
TXTT1       DEFM "COUNT BINFACE"
            DEFB 0
TXTT2       DEFM "THE UNFAIR RACE TO"
            DEFB 0
TXTT3       DEFM "WESTMINSTER"
            DEFB 0
TXTK1       DEFM "O LEFT   P RIGHT"
            DEFB 0
TXTK2       DEFM "Z TAP TO PARRY A PIE"
            DEFB 0
TXTK3       DEFM "C BUILD A FOOTBRIDGE"
            DEFB 0
TXTK4       DEFM "CANCEL HIS WAR CHEST, POUND"
            DEFB 0
TXTSTART    DEFM "PRESS SPACE TO STAND"
            DEFB 0
TXTHUD1     DEFM "CHEST           BELL"
            DEFB 0
TXTHUD2     DEFM "LID      PLANKS   HITS"
            DEFB 0
TXTCOUNT    DEFM "THE COUNT"
            DEFB 0
TXTOFF1     DEFM "I, THE RETURNING OFFICER,"
            DEFB 0
TXTOFF2     DEFM "DO HEREBY GIVE NOTICE:"
            DEFB 0
TXTBROKE    DEFM "HIS WAR CHEST IS CANCELLED."
            DEFB 0
TXTLOST     DEFM "YOU LOST YOUR DEPOSIT."
            DEFB 0
TXTSLIP     DEFM "THE BELL RANG. HE SLIPPED AWAY."
            DEFB 0
TXTC1       DEFM "THE ESTABLISHMENT"
            DEFB 0
TXTC2       DEFM "COUNT BINFACE"
            DEFB 0
TXTC3       DEFM "MAN WITH A CLIPBOARD"
            DEFB 0
TXTC4       DEFM "NONE OF THE ABOVE"
            DEFB 0
TXTCLOSE    DEFM "A NAIL-BITING CLOSE CALL."
            DEFB 0
TXTCLOSE2   DEFM "RECOUNT REFUSED. SPACE."
            DEFB 0
TXTSLIDE    DEFM "AN AGONISING LANDSLIDE."
            DEFB 0
TXTSLIDE2   DEFM "THE SEAT IS HELD. SPACE."
            DEFB 0

; ===========================================================================
; graphics: 2x3 cells, listed cell row by cell row
; ===========================================================================
SPRBIN      DEFB $07,$1F,$7F,$FF,$7F,$3F,$3F,$2F
            DEFB $E0,$F8,$FE,$FF,$FE,$FC,$FC,$F4
            DEFB $3F,$3F,$20,$20,$3F,$3F,$1F,$0F
            DEFB $FC,$FC,$04,$04,$FC,$FC,$F8,$F0
            DEFB $3F,$7F,$7F,$78,$7F,$3F,$38,$78
            DEFB $FC,$FE,$FE,$1E,$FE,$FC,$1C,$1E

SPRBORIS    DEFB $0F,$3F,$7F,$7F,$6C,$20,$26,$20
            DEFB $F0,$FC,$FE,$FE,$36,$04,$64,$04
            DEFB $23,$3F,$0F,$3F,$7B,$73,$73,$7F
            DEFB $C4,$FC,$F0,$FC,$DE,$CE,$CE,$FE
            DEFB $7F,$7F,$7F,$3F,$38,$38,$78,$78
            DEFB $FE,$FE,$FE,$FC,$1C,$1C,$1E,$1E

SPRPIE      DEFB $00,$3C,$7E,$FF,$7E,$3C,$00,$00
SPRPLANK    DEFB $00,$00,$FF,$FF,$FF,$00,$00,$00
SPRGND      DEFB $FF,$81,$81,$FF,$18,$18,$18,$FF
SPRWATER    DEFB $00,$00,$6C,$92,$00,$6C,$92,$00

; ===========================================================================
; variables
; ===========================================================================
SPW         DEFB 0
SPH         DEFB 0
SPCOL       DEFB 0
SPCNT       DEFB 0
SPATT       DEFB 0
NZF         DEFB 0
BORDC       DEFB 0
SEED        DEFW 1

PCOL        DEFB 4
PCOLO       DEFB 4
BCOL        DEFB 20
BCOLO       DEFB 20
BDIR        DEFB 1
BMOVE       DEFB 6
CHEST       DEFW 4000
HP          DEFB 4
BELL        DEFB 75
TICK        DEFB 50
PARRY       DEFB 0
PARRYCD     DEFB 0
PARRYOK     DEFB 0
PARRYTRY    DEFB 0
MOVEDLY     DEFB 0
FIREDLY     DEFB 40
PIEDLY      DEFB 3
PLANKS      DEFB 0
METER       DEFB 8
METERD      DEFB 0
INVUL       DEFB 0
ENDF        DEFB 0
CHANCE      DEFB 0
CLOSE       DEFB 0
CDONE       DEFB 0
CIDX        DEFB 0
CSPTR       DEFW 0
CVPTR       DEFW 0
TMPV        DEFW 0
VVALS       DEFS 8
SVALS       DEFS 8
PIES        DEFS 24

            END
