import java.io.File;
import com.android.apksig.ApkVerifier;

public class Verify {
    public static void main(String[] args) throws Exception {
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(args[0])).build().verify();
        if (!r.isVerified() || !(r.isVerifiedUsingV2Scheme() || r.isVerifiedUsingV3Scheme())) {
            throw new IllegalStateException("APK did not verify "+r.getErrors());
        }
        System.out.println("APK signing certificate verified for local installation only");
    }
}
