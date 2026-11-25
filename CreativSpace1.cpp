#include <iostream>
#include <vector>
#include <string>
#include <fstream>

using namespace std;

// Fungsi untuk merapikan path Windows (\ menjadi /) agar tidak error saat dibuka
string perbaikiPath(string path) {
    for (size_t i = 0; i < path.length(); i++) {
        if (path[i] == '\\') {
            path[i] = '/';
        }
    }
    return path;
}

void simpanKeFile(const string& nama, const vector<string>& NamaFile, const vector<string>& Judul, const vector<string>& Tanggal, const vector<string>& Deskripsi) {
    string filename = nama + "_data.txt";
    ofstream outfile(filename);
    if (outfile.is_open()) {
        outfile << NamaFile.size() << "\n";
        for (size_t i = 0; i < NamaFile.size(); i++) {
            outfile << NamaFile[i] << "\n";
            outfile << Judul[i] << "\n";
            outfile << Tanggal[i] << "\n";
            outfile << Deskripsi[i] << "\n";
        }
        outfile.close();
    }
}

int main() {
    string nama;
    int pilihanMenu;
    
    vector<string> NamaFile;
    vector<string> Judul;
    vector<string> Tanggal;
    vector<string> Deskripsi;
    int jumlahKarya = 0;

    // Login
    cout << "=========================================\n";
    cout << "   SELAMAT DATANG DI CREATIVSPACE        \n";
    cout << "=========================================\n";
    cout << "Silakan login menggunakan username\n";
    cout << "Masukkan Username Anda: ";
    getline(cin, nama);
    
    // Cek dan Muat Data Lama (Jika file username tersebut sudah ada di komputer)
    string filename = nama + "_data.txt";
    ifstream infile(filename);
    if (infile.is_open()) {
        string countStr;
        if (getline(infile, countStr)) {
            jumlahKarya = stoi(countStr);
            for (int i = 0; i < jumlahKarya; i++) {
                string f, j, t, d;
                getline(infile, f);
                getline(infile, j);
                getline(infile, t);
                getline(infile, d);
                
                NamaFile.push_back(f);
                Judul.push_back(j);
                Tanggal.push_back(t);
                Deskripsi.push_back(d);
            }
        }
        infile.close();
        cout << "\nData galeri untuk '" << nama << "' berhasil dimuat dari komputer.\n";
    } else {
        cout << "\nSelamat datang, " << nama << " (Akun baru / Belum ada data tersimpan).\n";
    }

    do {
        cout << "\n=========================================\n";
        cout << "       HALAMA UTAMA - RUANG GALERI       \n";
        cout << "=========================================\n";
        cout << "Total Karya Tersimpan: " << jumlahKarya << "\n";
        cout << "1. Upload Karya Baru\n";
        cout << "2. Lihat Daftar & Detail Karya\n";
        cout << "3. Bagikan Galeri / Salin Link\n";
        cout << "4. Logout / Keluar Aplikasi\n";
        cout << "Pilih menu (1-4): ";
        cin >> pilihanMenu;

        switch (pilihanMenu) {
case 1: {           
                string tempNamaFile, tempJudul, tempTanggal, tempDeskripsi;  
                cin.ignore();   
                cout << "\n--- FORM UPLOAD KARYA ---\n";
                cout << "Masukkan Nama File Foto Karya      : ";
                getline(cin, tempNamaFile);
                
                // Ubah \ menjadi / agar path aman dibaca Windows
                tempNamaFile = perbaikiPath(tempNamaFile);

                cout << "Masukkan Judul Karya               : ";
                getline(cin, tempJudul);
                cout << "Masukkan Tanggal Pembuatan         : ";
                getline(cin, tempTanggal);
                cout << "Masukkan Deskripsi Karya           : ";
                getline(cin, tempDeskripsi);

                NamaFile.push_back(tempNamaFile);
                Judul.push_back(tempJudul);
                Tanggal.push_back(tempTanggal);
                Deskripsi.push_back(tempDeskripsi);
                jumlahKarya++;

                simpanKeFile(nama, NamaFile, Judul, Tanggal, Deskripsi);
                cout << "\nKarya berhasil diunggah dan disimpan ke komputer!\n";
                break;
            
        }case 2: {
    if (NamaFile.empty()) {
        cout << "\n\n[Informasi] Belum ada karya...\n";
    } else {
        cout << "\n\n--- DAFTAR KARYA ---\n";
        for (size_t i = 0; i < NamaFile.size(); i++) {
            cout << i + 1 << ". " << Judul[i] << " (" << Tanggal[i] << ")\n";
        }
                        
        int pilihDetail;
        cout << "\nPilih nomor karya untuk melihat detail: ";
        cin >> pilihDetail;
        
        if (pilihDetail > 0 && pilihDetail <= jumlahKarya) {
            int idx = pilihDetail - 1;
            cout << "\n--- DETAIL KARYA ---\n";
            cout << "Nama File Foto : " << NamaFile[idx] << "\n";
            cout << "Judul          : " << Judul[idx] << "\n";
            cout << "Tanggal        : " << Tanggal[idx] << "\n";
            cout << "Deskripsi      : " << Deskripsi[idx] << "\n";

            // Membuka file foto dengan tanda kutip ganda agar spasi di path terbaca
            char bukaFoto;
            cout << "\nApakah Anda ingin membuka file foto ini? (y/n): ";
            cin >> bukaFoto;
            if (bukaFoto == 'y' || bukaFoto == 'Y') {
                string command = "start \"\" \"" + NamaFile[idx] + "\"";
                system(command.c_str());
            }
        }
        else { 
            cout << "\nPilihan tidak valid.\n";
        }
    }
    break;
}
            case 3: {
                cout << "\n--- HALAMAN BERBAGI ---\n";
                cout << "Link Galeri Anda: https://creativspace.web/" << nama << "\n";
                break;
            }
            case 4: {
                cout << "\nTerima kasih telah menggunakan CreativSpace. Anda telah keluar.\n";
                break;
            }
            default: {
                cout << "\nPilihan tidak valid. Silakan pilih menu 1-4.\n";
                break;
            }
        }
    } while (pilihanMenu != 4);

    return 0;
}