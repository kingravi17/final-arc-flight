package games.finalarc.flight;

import java.io.File;
import java.io.FileNotFoundException;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

public final class ScoreProvider extends ContentProvider {
    public boolean onCreate(){return true;}
    static boolean valid(String name){
        return name!=null && name.matches("FinalArc-[a-f0-9-]{36}\\.(png|json)");
    }
    private File file(Uri uri){
        if(uri.getPathSegments().size()!=1 || !valid(uri.getLastPathSegment()))
            throw new IllegalArgumentException("Unknown export");
        return new File(getContext().getCacheDir(),uri.getLastPathSegment());
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException{
        if(!"r".equals(mode)) throw new FileNotFoundException("Read only");
        return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    public String getType(Uri uri){return GameActivity.mime(file(uri).getName());}
    public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        File f=file(uri);
        if(projection==null)projection=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor rows=new MatrixCursor(projection);
        MatrixCursor.RowBuilder row=rows.newRow();
        for(String col:projection){
            if(OpenableColumns.DISPLAY_NAME.equals(col))row.add(f.getName());
            else if(OpenableColumns.SIZE.equals(col))row.add(f.length());
            else row.add(null);
        }
        return rows;
    }
    public Uri insert(Uri u,ContentValues v){ throw new UnsupportedOperationException(); }
    public int update(Uri u,ContentValues v,String s,String[] a){ throw new UnsupportedOperationException(); }
    public int delete(Uri u,String s,String[] a){ throw new UnsupportedOperationException(); }
}
